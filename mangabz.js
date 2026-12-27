class Mangabz extends ComicSource {
    name = "Mangabz"
    key = "mangabz"
    version = "1.0.0"
    minAppVersion = "1.4.0"
    url = ""

    base = "https://www.mangabz.com"

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
            "Referer": this.base + "/",
        }
    }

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

    _text(e) { return e ? String(e.text).replace(/\s+/g, " ").trim() : ""; }

    // 把列表缩略图（_180x240_xx）换成更大尺寸（_360x480_82）
    _big(u) { return String(u || "").replace(/_(\d+)x(\d+)_\d+(\.(?:jpg|jpeg|png|webp))$/i, "_360x480_82$3"); }

    async get(path) {
        let lastErr = "unknown";
        for (let i = 0; i < 4; i++) {
            try {
                const res = await Network.get(this.base + path, this.headers);
                if (res.status === 200) return res.body;
                lastErr = `HTTP ${res.status}`;
            } catch (e) { lastErr = e; }
        }
        throw lastErr;
    }

    parseList(doc) {
        const out = new Map();
        for (const item of doc.querySelectorAll(".mh-item")) {
            const a = item.querySelector("h2.title a, .title a");
            if (!a) continue;
            const href = a.attributes["href"] || "";
            if (!/^\/\d+bz\/$/.test(href)) continue;
            const title = (a.attributes["title"] || "").trim() || this._text(a);
            if (!title) continue;
            const img = item.querySelector("img");
            const cover = img ? this._big(img.attributes["src"] || "") : "";
            if (!out.has(href)) out.set(href, new Comic({
                id: href, title, cover,
                subTitle: this._text(item.querySelector(".chapter a")),
            }));
        }
        return [...out.values()];
    }

    explore = [{
        title: "Mangabz",
        type: "multiPageComicList",
        load: async (page) => {
            const doc = new HtmlDocument(await this.get(`/manga-list-p${page}/`));
            const comics = this.parseList(doc);
            return { comics, maxPage: comics.length ? page + 1 : page };
        }
    }];

    search = {
        load: async (keyword, options, page) => {
            const doc = new HtmlDocument(await this.get(`/search?title=${encodeURIComponent(String(keyword).trim())}&page=${page}`));
            const comics = this.parseList(doc);
            return { comics, maxPage: comics.length ? page + 1 : page };
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const doc = new HtmlDocument(await this.get(id));
            const title = this._text(doc.querySelector(".detail-info-title")) || id;
            const coverImg = doc.querySelector(".detail-info-cover");
            const cover = coverImg ? this._big(coverImg.attributes["src"] || "") : "";
            let author = "";
            const tip = doc.querySelector(".detail-info-tip");
            if (tip) {
                const txt = this._text(tip);
                const mm = txt.match(/作者[:：]\s*([^ 　]+)/);
                if (mm) author = mm[1];
            }
            const desc = this._text(doc.querySelector(".detail-info-content"));
            const chapters = new Map();
            for (const a of doc.querySelectorAll(".detail-list-form-con a[href]")) {
                const href = a.attributes["href"] || "";
                if (!/^\/m\d+\/$/.test(href)) continue;
                if (!chapters.has(href)) chapters.set(href, this._text(a));
            }
            const tags = {};
            if (author) tags["作者"] = [author];
            return { title, cover, description: desc, tags, chapters };
        },

        loadEp: async (comicId, epId) => {
            const path = epId; // /m12345/
            const html = await this.get(path);
            const cidM = path.match(/^\/m(\d+)\/$/);
            const countM = html.match(/MANGABZ_IMAGE_COUNT\s*=\s*(\d+)/);
            if (!cidM || !countM) throw "未读到章节信息，可能需原站访问";
            const cid = cidM[1];
            const count = parseInt(countM[1]);
            if (count < 1) throw "无图片";
            const images = [];
            const seen = new Set();
            for (let page = 1; page <= 300 && images.length < count; page++) {
                const data = this.unpack(await this.get(`${path}chapterimage.ashx?cid=${cid}&page=${page}`));
                const pix = (data.match(/pix\s*=\s*"([^"]+)"/) || [])[1];
                const pv = (data.match(/pvalue\s*=\s*\[([\s\S]*?)\]/) || [])[1];
                const key = (data.match(/key\s*=\s*'([^']+)'/) || [])[1];
                if (!pix || !pv || !key) break;
                let arr;
                try { arr = JSON.parse("[" + pv + "]"); }
                catch (e) { arr = pv.split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean); }
                if (!arr.length) break;
                let added = 0;
                for (const v of arr) {
                    const u = `${pix}${v}?cid=${cid}&key=${encodeURIComponent(key)}&uk=`;
                    if (!seen.has(u)) { seen.add(u); images.push(u); added++; }
                }
                if (!added) break;
            }
            if (!images.length) throw "未解析到图片";
            return { images: images.slice(0, count) };
        },

        onImageLoad: () => ({ headers: { "Referer": this.base + "/" } }),
        enableTagsTranslate: false,
    }
}
