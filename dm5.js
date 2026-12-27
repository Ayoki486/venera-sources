class Dm5 extends ComicSource {
    name = "动漫屋"
    key = "dm5"
    version = "1.1.0"
    minAppVersion = "1.4.0"
    url = ""

    base = "https://m.dm5.com"

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
            "Referer": this.base + "/",
        }
    }

    _clean(s) {
        return String(s || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    }

    async get(path) {
        let last = "unknown";
        for (let i = 0; i < 3; i++) {
            try {
                const res = await Network.get(this.base + path, this.headers);
                if (res.status === 200) return res.body;
                last = `HTTP ${res.status}`;
            } catch (e) { last = e; }
        }
        throw last;
    }

    // P.A.C.K.E.R 纯数据解包（不执行脚本）
    unpack(input) {
        const m = String(input).match(/\}\('((?:\\.|[^'\\])*)',\s*(\d+),\s*(\d+),\s*'((?:\\.|[^'\\])*)'\.split\('\|'\)/s);
        if (!m) return input;
        const un = s => s.replace(/\\'/g, "'").replace(/\\\//g, "/").replace(/\\\\/g, "\\");
        const payload = un(m[1]), radix = parseInt(m[2]), count = parseInt(m[3]);
        const words = un(m[4]).split("|");
        const alpha = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const enc = v => { let o = ""; do { o = alpha[v % radix] + o; v = Math.floor(v / radix); } while (v > 0); return o; };
        const table = {};
        for (let i = 0; i < count && i < words.length; i++) if (words[i]) table[enc(i)] = words[i];
        return payload.replace(/\b[0-9A-Za-z]+\b/g, w => (table[w] !== undefined ? table[w] : w));
    }

    // 正则解析列表（避免对大页面用 HtmlDocument）
    parseList(html) {
        const out = new Map();
        const re = /<a\b([^>]*?)>\s*<img\b([^>]*?)>/g;
        let m;
        while ((m = re.exec(html)) !== null) {
            const a = m[1], img = m[2];
            const hm = a.match(/href="([^"]+)"/);
            if (!hm) continue;
            const id = hm[1];
            if (!/^\/manhua-[\w-]+\/$/.test(id)) continue;
            let title = this._clean((a.match(/title="([^"]*)"/) || [])[1] || "");
            if (!title) continue;
            let cover = (img.match(/(?:data-src|data-original|data-lazy-src|src)="([^"]+)"/) || [])[1] || "";
            if (cover.startsWith("//")) cover = "https:" + cover;
            if (!out.has(id)) out.set(id, new Comic({ id, title, cover }));
        }
        return [...out.values()];
    }

    explore = [{
        title: "动漫屋",
        type: "multiPartPage",
        load: async () => {
            const comics = this.parseList(await this.get("/"));
            return [{ title: "推荐", comics }];
        }
    }];

    search = {
        load: async (keyword, options, page) => {
            const html = await this.get(`/search?title=${encodeURIComponent(String(keyword).trim())}`);
            return { comics: this.parseList(html), maxPage: 1 };
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    _meta(html, name) {
        let m = html.match(new RegExp('property="og:' + name + '"\\s+content="([^"]*)"', "i"))
            || html.match(new RegExp('content="([^"]*)"\\s+property="og:' + name + '"', "i"));
        return m ? m[1] : "";
    }

    comic = {
        loadInfo: async (id) => {
            const html = await this.get(id);
            let title = this._meta(html, "title");
            if (!title) {
                const h = html.match(/<h1[^>]*class="[^"]*detail-main-info-title[^"]*"[^>]*>([\s\S]*?)<\/h1>/) || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
                title = h ? this._clean(h[1]) : String(id);
            }
            const cover = this._meta(html, "image");
            let author = this._clean((html.match(/class="detail-main-info-author"[^>]*>([\s\S]*?)<\/(?:p|div|span)>/) || [])[1] || "");
            author = author.replace(/^作者[:：]\s*/, "");
            const desc = this._meta(html, "description") || this._clean((html.match(/class="detail-desc"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "");

            const chapters = new Map();
            const collect = (re) => {
                let m;
                while ((m = re.exec(html)) !== null) {
                    const href = m[1];
                    if (!chapters.has(href)) chapters.set(href, this._clean(m[2]));
                }
            };
            collect(/<a\b[^>]*href="(\/m\d+\/)"[^>]*class="[^"]*chapteritem[^"]*"[^>]*>([\s\S]*?)<\/a>/g);
            if (!chapters.size) collect(/<a\b[^>]*href="(\/m\d+\/)"[^>]*>([\s\S]*?)<\/a>/g);

            const tags = {};
            if (author) tags["作者"] = [author];
            return { title, cover, description: desc, tags, chapters };
        },

        loadEp: async (comicId, epId) => {
            const body = await this.get(epId);
            const data = this.unpack(body);
            const m = data.match(/(?:newImgs|chapterImages)\s*=\s*\[([\s\S]*?)\]/);
            if (!m) {
                if (String(body).includes("view-lock") || String(body).includes("win-pay")) {
                    throw "此章节需要在动漫屋原站登录或付费阅读";
                }
                throw "未找到图片列表，可能页面结构变化或需原站阅读";
            }
            const images = [];
            const re = /["'](https:\/\/[^"']+\.cdndm5\.com\/[^"']+)["']/g;
            let mm;
            while ((mm = re.exec(m[1])) !== null) images.push(mm[1].replace(/\\\//g, "/"));
            if (!images.length) throw "未解析到图片";
            return { images };
        },

        onImageLoad: () => ({ headers: { "Referer": this.base + "/" } }),
        enableTagsTranslate: false,
    }
}
