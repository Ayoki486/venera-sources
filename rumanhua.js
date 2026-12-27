class RuManHua extends ComicSource {
    name = "如漫画"
    key = "rumanhua"
    version = "1.0.1"
    minAppVersion = "1.4.0"
    url = ""

    settings = {
        domain: { title: "域名", type: "input", default: "m.rumanhua2.com" }
    }

    get baseUrl() { return `http://${this.loadSetting('domain')}` }

    get headers() {
        return {
            "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Mobile Safari/537.36",
            "Referer": this.baseUrl + "/",
        }
    }

    atob(s) {
        const t = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        s = String(s).replace(/[^A-Za-z0-9+/]/g, "");
        let out = "", buf = 0, bits = 0;
        for (const ch of s) {
            buf = ((buf << 6) | t.indexOf(ch)) & 0xffffff; bits += 6;
            if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 0xff); }
        }
        return out;
    }

    cover(pic) {
        if (!pic) return "";
        if (pic.startsWith("http")) return pic;
        return `https://p6.ecombdimg.com/${pic}~tplv-scl3phc04j-image.jpeg`;
    }

    async post(path, body) {
        const res = await Network.post(this.baseUrl + path, {
            ...this.headers,
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
        }, body);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        return JSON.parse(res.body);
    }

    async getHtml(path) {
        const res = await Network.get(this.baseUrl + path, this.headers);
        if (res.status !== 200) throw `Invalid status code: ${res.status}`;
        return res.body;
    }

    idOf(href) { return href.replace(/^https?:\/\/[^/]+/, "").split("/").filter(x => x)[0]; }

    parseApiList(data) {
        return (data || []).map(e => new Comic({
            id: e.id,
            title: e.bookName ?? e.name,
            cover: this.cover(e.coverPic ?? e.imgurl),
            subTitle: e.authorName ?? e.author,
            description: e.latestChapterName ?? e.remarks,
        }));
    }

    explore = [{
        title: "如漫画",
        type: "singlePageWithMultiPart",
        load: async () => {
            const doc = new HtmlDocument(await this.getHtml("/"));
            const result = {};
            for (const block of doc.querySelectorAll(".mults")) {
                const title = block.querySelector(".mult-head")?.text?.trim();
                if (!title) continue;
                result[title] = block.querySelectorAll("li a").map(a => new Comic({
                    id: this.idOf(a.attributes["href"]),
                    title: a.attributes["title"],
                    cover: a.querySelector("img")?.attributes["data-src"],
                    subTitle: a.querySelectorAll("p")[1]?.text,
                }));
            }
            return result;
        }
    }];

    category = {
        title: "如漫画",
        parts: [
            {
                name: "分类",
                type: "fixed",
                categories: ["冒险","热血","都市","玄幻","悬疑","耽美","恋爱","生活","搞笑","穿越","修真","后宫","女主","古风","连载","完结"],
                itemType: "category",
                categoryParams: Array.from({length: 16}, (_, i) => `sort/${i + 1}`),
            },
            {
                name: "排行",
                type: "fixed",
                categories: ["精品榜","人气榜","推荐榜","黑马榜","最近更新","新漫画"],
                itemType: "category",
                categoryParams: Array.from({length: 6}, (_, i) => `rank/${i + 1}`),
            },
        ],
        enableRankingPage: false,
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            const [type, s] = param.split("/");
            const ret = await this.post(`/data/${type}`, `s=${s}&p=${page}`);
            if (ret.code != "200") return { comics: [], maxPage: page - 1 };
            const comics = this.parseApiList(ret.data);
            return { comics, maxPage: comics.length < 20 ? page : Math.max(page, 5) };
        }
    }

    search = {
        load: async (keyword, options, page) => {
            keyword = String(keyword).trim();
            if (keyword.length < 2 || keyword.length > 12) throw "关键词需要 2-12 个字";
            // 先访问首页，拿到 server_session Cookie
            if (!this._warmed) { try { await this.getHtml("/"); } catch (e) {} this._warmed = true; }
            const res = await Network.post(this.baseUrl + "/s", {
                ...this.headers,
                "Origin": this.baseUrl,
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                "X-Requested-With": "XMLHttpRequest",
            }, `k=${encodeURIComponent(keyword)}`);
            if (res.status !== 200) throw `搜索请求失败: HTTP ${res.status}`;
            let ret;
            try { ret = JSON.parse(res.body); } catch (e) { throw `搜索返回的不是 JSON: ${String(res.body).slice(0, 120)}`; }
            if (ret.code != "200") throw `搜索返回 code=${ret.code} msg=${ret.msg}`;
            if (!Array.isArray(ret.data)) throw `搜索数据格式异常: ${JSON.stringify(ret.data).slice(0, 120)}`;
            const comics = ret.data.map(e => new Comic({
                id: String(e.id),
                title: e.name ?? e.bookName ?? "",
                cover: this.cover(e.imgurl ?? e.pic ?? e.coverPic),
                subTitle: e.author ?? e.authorName ?? "",
                description: e.remarks ?? e.lastchaptername ?? e.latestChapterName ?? "",
            }));
            return { comics, maxPage: 1 };
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const doc = new HtmlDocument(await this.getHtml(`/${id}/`));
            const title = doc.querySelector("h1.name")?.text?.trim();
            const cover = doc.querySelector(".thumbnail img")?.attributes["data-src"];
            const description = doc.querySelector(".cartoon-introduction p")?.text?.trim();
            const tags = doc.querySelectorAll(".comic-tags span").map(e => e.text.trim()).filter(e => e);
            let author = "", updateTime = "";
            for (const p of doc.querySelectorAll(".comic-info-detail p")) {
                const t = p.text.trim();
                if (t.startsWith("作者：")) author = t.slice(3);
                if (t.startsWith("更新：")) updateTime = t.slice(3);
            }
            const list = doc.querySelectorAll(".chaplist-box li a").map(a => ({
                id: a.attributes["href"].split("/").pop().replace(".html", ""),
                name: a.text.trim(),
            }));
            if (doc.querySelector(".chaplist-more")) {
                try {
                    const ret = await this.post("/morechapter", `id=${id}`);
                    if (ret.code == "200") for (const c of ret.data) list.push({ id: c.chapterid, name: c.chaptername });
                } catch (e) {}
            }
            const chapters = new Map();
            for (const c of list.reverse()) if (!chapters.has(c.id)) chapters.set(c.id, c.name);

            const recommend = doc.querySelectorAll(".mults li a").map(a => new Comic({
                id: this.idOf(a.attributes["href"]),
                title: a.attributes["title"],
                cover: a.querySelector("img")?.attributes["data-src"],
            }));
            return {
                title, cover, description,
                tags: { "作者": author ? [author] : [], "更新": updateTime ? [updateTime] : [], "标签": tags },
                chapters, recommend,
            };
        },

        loadEp: async (comicId, epId) => {
            const html = await this.getHtml(`/${comicId}/${epId}.html`);
            const keyIndex = parseInt(html.match(/readerContainer" data-id="(\d+)"/)[1]);
            const packed = html.match(/<script type="text\/javascript">\s*eval([\s\S]*?)<\/script>/)[1];
            const unpacked = new Function("return " + packed)();
            const enc = unpacked.match(/="([^"]+)"/)[1];
            const keys = ["c21raHkyNTg=","c21rZDk1ZnY=","bWQ0OTY5NTI=","Y2Rjc2R3cQ==","dmJmc2EyNTY=",
                          "Y2F3ZjE1MWM=","Y2Q1NmN2ZGE=","OGtpaG50OQ==","ZHNvMTV0bG8=","NWtvNnBsaHk="];
            const key = this.atob(keys[keyIndex]);
            const data = this.atob(enc);
            let x = "";
            for (let i = 0; i < data.length; i++) x += String.fromCharCode(data.charCodeAt(i) ^ key.charCodeAt(i % key.length));
            return { images: JSON.parse(this.atob(x)) };
        },

        onImageLoad: () => ({ headers: { "Referer": this.baseUrl + "/" } }),
        enableTagsTranslate: false,
    }
}
