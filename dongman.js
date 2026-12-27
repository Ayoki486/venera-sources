class Dongman extends ComicSource {
    name = "咚漫漫画"
    key = "dongman"
    version = "1.1.0"
    minAppVersion = "1.4.0"
    url = ""

    base = "https://www.dongmanmanhua.cn"

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
            "Referer": this.base + "/",
        }
    }

    _clean(s) {
        return String(s || "").replace(/<[^>]*>/g, " ")
            .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(parseInt(d, 10)))
            .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
            .replace(/\s+/g, " ").trim();
    }

    // 去掉图床的缩略 resize 参数，拿原图
    _big(u) { return String(u || "").replace(/[?&]x-oss-process=[^"']*$/i, ""); }

    async get(path) {
        const url = path.startsWith("http") ? path : (path.startsWith("//") ? "https:" + path : this.base + path);
        let last = "unknown";
        for (let i = 0; i < 3; i++) {
            try {
                const res = await Network.get(url, this.headers);
                if (res.status === 200) return res.body;
                last = `HTTP ${res.status}`;
            } catch (e) { last = e; }
        }
        throw last;
    }

    // 从整段 HTML 里用正则取卡片（避免 HtmlDocument 对大页面解析的内存预算）
    parseCards(html) {
        const out = new Map();
        const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/g;
        let m;
        while ((m = re.exec(html)) !== null) {
            const attrs = m[1], inner = m[2];
            const hm = attrs.match(/href="([^"]+)"/);
            if (!hm) continue;
            const no = (hm[1].match(/[?&]title_?[Nn]o=(\d+)/) || [])[1];
            if (!no) continue;
            if (!/card_item/.test(attrs) && !/class="[^"]*subj/.test(inner)) continue;
            let t = (inner.match(/class="subj"[^>]*>([^<]*)/) || [])[1];
            if (t === undefined) t = (attrs.match(/title="([^"]*)"/) || [])[1] || "";
            t = this._clean(t);
            if (!t) continue;
            const c = this._big((inner.match(/<img\b[^>]*\bsrc="([^"]+)"/) || [])[1] || "");
            if (!out.has(no)) out.set(no, new Comic({ id: no, title: t, cover: c }));
        }
        return [...out.values()];
    }

    explore = [{
        title: "咚漫漫画",
        type: "multiPartPage",
        load: async () => {
            const comics = this.parseCards(await this.get("/dailySchedule"));
            return [{ title: "最近更新", comics }];
        }
    }];

    search = {
        load: async (keyword, options, page) => {
            const html = await this.get(`/search?keyword=${encodeURIComponent(String(keyword).trim())}&page=${page}`);
            const comics = this.parseCards(html);
            return { comics, maxPage: comics.length ? page + 1 : page };
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    _meta(html, name) {
        let m = html.match(new RegExp('property="og:' + name + '"\\s+content="([^"]*)"', "i"))
            || html.match(new RegExp('content="([^"]*)"\\s+property="og:' + name + '"', "i"));
        return m ? m[1] : "";
    }

    _addChapters(html, map) {
        const re = /<a\b[^>]*href="([^"]*[?&]episode_no=\d+[^"]*)"[^>]*>([\s\S]*?)<\/a>/g;
        let m;
        while ((m = re.exec(html)) !== null) {
            const href = m[1];
            const name = this._clean(m[2]);
            if (!map.has(href)) map.set(href, name);
        }
    }

    comic = {
        loadInfo: async (id) => {
            const html = await this.get(`/episodeList?titleNo=${id}`);
            let title = "";
            const h1 = html.match(/<h1[^>]*class="[^"]*subj[^"]*"[^>]*>([^<]*)/) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
            if (h1) title = this._clean(h1[1]);
            if (!title) title = this._clean(this._meta(html, "title"));
            if (!title) title = String(id);
            const cover = this._big(this._meta(html, "image") || ((html.match(/class="thmb"[^>]*>\s*<img[^>]+src="([^"]+)"/) || [])[1] || ""));
            const author = this._clean((html.match(/class="author"[^>]*>([\s\S]*?)<\/(?:span|a|div)>/) || [])[1] || "");
            const desc = this._meta(html, "description") || this._clean((html.match(/class="summary"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "");

            const chapters = new Map();
            this._addChapters(html, chapters);

            // 目录分页
            const pages = new Set();
            let pr, m;
            pr = new RegExp("titleNo=" + id + "[^\"']*?page=(\\d+)", "g");
            while ((m = pr.exec(html)) !== null) { const n = parseInt(m[1]); if (n > 1) pages.add(n); }
            pr = new RegExp("page=(\\d+)[^\"']*?titleNo=" + id, "g");
            while ((m = pr.exec(html)) !== null) { const n = parseInt(m[1]); if (n > 1) pages.add(n); }
            for (const p of [...pages].filter(x => x <= 100)) {
                try { this._addChapters(await this.get(`/episodeList?titleNo=${id}&page=${p}`), chapters); } catch (e) {}
            }

            const entries = [...chapters.entries()].sort((a, b) => {
                const na = parseInt((a[0].match(/episode_no=(\d+)/) || [0, 0])[1]);
                const nb = parseInt((b[0].match(/episode_no=(\d+)/) || [0, 0])[1]);
                return nb - na;
            });
            const tags = {};
            if (author) tags["作者"] = [author];
            return { title, cover, description: desc, tags, chapters: new Map(entries) };
        },

        loadEp: async (comicId, epId) => {
            const html = await this.get(epId);
            const images = [];
            const seen = new Set();
            let re = /<img\b[^>]*\bdata-url="([^"]+)"/g;
            let m;
            while ((m = re.exec(html)) !== null) {
                const u = m[1];
                if (u.startsWith("https://") && !seen.has(u)) { seen.add(u); images.push(u); }
            }
            if (!images.length) {
                re = /(https:\/\/cdn[a-z-]*\.dongmanmanhua\.cn\/[^"']+\.(?:jpg|jpeg|png|webp))(?:\?[^"']*)?/g;
                while ((m = re.exec(html)) !== null) {
                    const u = m[1];
                    if (!seen.has(u)) { seen.add(u); images.push(u); }
                }
            }
            if (!images.length) throw "此章节需要在咚漫原站登录、购买或使用原站 App 阅读";
            return { images };
        },

        onImageLoad: () => ({ headers: { "Referer": this.base + "/" } }),
        enableTagsTranslate: false,
    }
}
