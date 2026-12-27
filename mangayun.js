class MangaYun extends ComicSource {
    name = "云漫"
    key = "mangayun"
    version = "1.0.0"
    minAppVersion = "1.4.0"
    url = ""

    base = "https://mangayun.com"
    SALT = "ym-manga_yun-2026_v9-aegis_" + (((2026 * 7) ^ 90) & 255).toString(16)

    // ---------- 纯 JS SHA-256（UTF-8） ----------
    sha256(str) {
        const bytes = [];
        const s = unescape(encodeURIComponent(String(str)));
        for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
        const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
        const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        const l = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (l >>> (i * 8)) & 0xff);
        const w = new Array(64);
        const r = (x, n) => (x >>> n) | (x << (32 - n));
        for (let o = 0; o < bytes.length; o += 64) {
            for (let i = 0; i < 16; i++) w[i] = (bytes[o+i*4] << 24) | (bytes[o+i*4+1] << 16) | (bytes[o+i*4+2] << 8) | bytes[o+i*4+3];
            for (let i = 16; i < 64; i++) {
                const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3);
                const s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10);
                w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
            }
            let [a, b, c, d, e, f, g, h] = H;
            for (let i = 0; i < 64; i++) {
                const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
                const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
                h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
            H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
        }
        return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
    }

    sign(path, body) {
        const ts = Date.now().toString();
        const nonce = Math.random().toString(36).substring(2, 8) + Math.random().toString(36).substring(2, 8);
        const feat = "f";
        const l = this.sha256(`${this.SALT}|${Math.floor(parseInt(ts) / 3e5)}|${path.slice(0, 12)}`);
        let pow = 0;
        for (; pow < 4096; pow++) {
            if (this.sha256(`${l}:${ts}:${nonce}:${feat}:${pow}`).startsWith("00")) break;
        }
        const bh = body ? this.sha256(body) : "";
        return {
            "x-ym-ts": ts, "x-ym-nonce": nonce, "x-ym-pow": String(pow), "x-ym-feat": feat,
            "x-ym-sign": this.sha256(`${path}|${bh}|${ts}|${nonce}|${feat}|${pow}|${l}`),
        };
    }

    async api(path, obj) {
        const body = obj ? JSON.stringify(obj) : "";
        const headers = {
            "Content-Type": "application/json",
            "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Mobile Safari/537.36",
            "Referer": this.base + "/",
            ...this.sign(path, body),
        };
        const res = obj
            ? await Network.post(this.base + path, headers, body)
            : await Network.get(this.base + path, headers);
        if (res.status !== 200) throw `云漫请求失败 HTTP ${res.status}: ${String(res.body).slice(0, 120)}`;
        return JSON.parse(res.body).data;
    }

    // 漫画 id = siteId::detailUrl
    makeId(siteId, url) { return `${siteId}::${url}`; }
    splitId(id) { const i = id.indexOf("::"); return [id.slice(0, i), id.slice(i + 2)]; }

    toComic(e, siteId, siteName) {
        const sid = e.siteId ?? siteId;
        const id = e.id && String(e.id).includes("::") ? e.id : this.makeId(sid, e.detailUrl);
        return new Comic({
            id,
            title: e.title ?? "",
            cover: e.coverUrl ?? "",
            subTitle: e.siteName ?? siteName ?? "",
            description: e.description ?? "",
        });
    }

    explore = [{
        title: "云漫",
        type: "singlePageWithMultiPart",
        load: async () => {
            const d = await this.api("/api/home-sections");
            const result = {};
            if (d?.popular?.length) result["热门"] = d.popular.map(e => this.toComic(e));
            if (d?.recent?.length) result["最近更新"] = d.recent.map(e => this.toComic(e));
            return result;
        }
    }];

    search = {
        load: async (keyword, options, page) => {
            keyword = String(keyword).trim();
            const site = options?.[0];
            const body = site && site !== "all" ? { keyword, siteId: site } : { keyword };
            const groups = await this.api("/api/search", body);
            const comics = [];
            for (const g of groups || []) {
                for (const e of g.results || []) comics.push(this.toComic(e, g.siteId, g.siteName));
            }
            return { comics, maxPage: 1 };
        },
        optionList: [{
            type: "select",
            options: [
                "all-全部站点", "hipmh-云漫极速", "baozimh-包子漫画", "rumanhua-如漫画",
                "manhuazhijia-漫画之家", "mangacopy-拷贝漫画", "tuku-图库漫画", "comicbox-歪歪漫画",
            ],
            label: "站点",
        }],
        enableTagsSuggestions: false,
    }

    comic = {
        loadInfo: async (id) => {
            const [siteId, detailUrl] = this.splitId(id);
            const d = await this.api("/api/details", { siteId, detailUrl });
            const chapters = new Map();
            const list = (d.chapters || []).slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            for (const c of list) chapters.set(String(c.url ?? c.id), c.name ?? c.title ?? "");
            const tags = {};
            if (d.author) tags["作者"] = [].concat(d.author);
            tags["来源"] = [siteId];
            return new ComicDetails({
                title: d.title,
                cover: d.coverUrl,
                description: d.description ?? d.intro ?? "",
                tags,
                chapters,
                url: d.sourceUrl ?? detailUrl,
            });
        },

        loadEp: async (comicId, epId) => {
            const [siteId, detailUrl] = this.splitId(comicId);
            const d = await this.api("/api/chapter-images", {
                siteId, chapterUrl: epId, detailUrl, refresh: false,
            });
            return { images: d.images || [] };
        },

        onImageLoad: (url) => ({
            headers: { "Referer": this.base + "/", "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Mobile Safari/537.36" },
        }),
        enableTagsTranslate: false,
    }
}
