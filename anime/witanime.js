const mangayomiSources = [{
    "name": "WitAnime",
    "lang": "ar",
    "baseUrl": "https://witanime.site",
    "apiUrl": "",
    "iconUrl": "https://witanime.site/apple-touch-icon.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.41",
    "pkgPath": "",
    "notes": "Add Skip Hgcloud preference (enabled by default) to speed up episode loading and reduce HTTP 429 risk on iOS"
}];

class DefaultExtension extends MProvider {
    get baseUrl() {
        const raw = (this.source && this.source.baseUrl) ? this.source.baseUrl : "https://witanime.site";
        return raw.replace(/\/+$/, "");
    }

    get ua() {
        return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    }

    baseHeaders(referer) {
        const h = {
            "User-Agent": this.ua,
            "sec-ch-ua": '"Chromium";v="131", "Google Chrome";v="131", "Not_A Brand";v="24"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "Accept-Language": "ar,en-US;q=0.9,en;q=0.8"
        };
        if (referer) h["Referer"] = referer;
        return h;
    }

    getHeaders(url) {
        return this.baseHeaders(`${this.baseUrl}/`);
    }

    get supportsLatest() {
        return true;
    }

    absUrl(url) {
        if (!url) return "";
        const t = String(url).trim();
        if (!t || t === "null" || t === "undefined" || t === "#" || t.startsWith("javascript:")) return "";
        if (t.startsWith("http://") || t.startsWith("https://")) return t;
        if (t.startsWith("//")) return "https:" + t;
        return this.baseUrl + (t.startsWith("/") ? t : "/" + t);
    }

    getHost(url) {
        const m = String(url || "").match(/^https?:\/\/([^\/\?#]+)/i);
        return m ? m[1].toLowerCase() : "";
    }

    getOrigin(url) {
        const m = String(url || "").match(/^(https?:\/\/[^\/\?#]+)/i);
        return m ? m[1].toLowerCase() : "";
    }

    getHeader(headers, name) {
        if (!headers || typeof headers !== "object") return "";
        const target = String(name || "").toLowerCase();
        for (const k in headers) {
            if (Object.prototype.hasOwnProperty.call(headers, k) && k.toLowerCase() === target) {
                return headers[k];
            }
        }
        return "";
    }

    getResUrl(res) {
        if (!res) return "";
        if (res.request && res.request.url) return String(res.request.url);
        if (res.request && res.request.uri) return String(res.request.uri);
        if (res.realUri) return String(res.realUri);
        if (res.finalUrl) return String(res.finalUrl);
        if (res.redirectUrl) return String(res.redirectUrl);
        if (res.url) return String(res.url);
        if (Array.isArray(res.redirects) && res.redirects.length > 0) {
            const last = res.redirects[res.redirects.length - 1];
            if (last && last.location) return String(last.location);
            if (typeof last === "string") return last;
        }
        return "";
    }

    makeNoRedirClient(useDart) {
        const optsList = useDart
            ? [
                { "useDartHttpClient": true, "followRedirects": false, "maxRedirects": 0 },
                { "useDartHttpClient": true, "followRedirects": false }
            ]
            : [
                { "followRedirects": false, "maxRedirects": 0 },
                { "followRedirects": false }
            ];
        for (let i = 0; i < optsList.length; i++) {
            try {
                return new Client(optsList[i]);
            } catch (e) {}
        }
        return null;
    }

    sleep(ms) {
        if (typeof setTimeout !== "function") return Promise.resolve();
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    withTimeout(promise, ms, fallbackVal) {
        if (typeof setTimeout !== "function") return promise;
        const guard = new Promise((resolve) => {
            setTimeout(() => resolve(fallbackVal), ms);
        });
        return Promise.race([
            promise.then((v) => v, () => fallbackVal),
            guard
        ]);
    }

    async safeGet(client, url, headers) {
        try {
            return { ok: true, res: await client.get(url, headers) };
        } catch (e) {
            return { ok: false, error: String(e).substring(0, 100) };
        }
    }

    async safePost(client, url, headers, body) {
        try {
            return { ok: true, res: await client.post(url, headers, body) };
        } catch (e) {
            return { ok: false, error: String(e).substring(0, 100) };
        }
    }

    diagRow(msg, idx) {
        const suffix = typeof idx === "number" ? `-${idx}` : "";
        return {
            url: `${this.baseUrl}/debug${suffix}.mp4`,
            quality: `[v41] ${msg}`,
            originalUrl: `${this.baseUrl}/debug${suffix}.mp4`,
            headers: { "User-Agent": this.ua }
        };
    }

    rateLimitRow(stage) {
        const suffix = stage ? ` (${stage})` : "";
        return {
            url: `${this.baseUrl}/rate-limited.mp4`,
            quality: `Rate Limited (HTTP 429)${suffix} — Switch Wi-Fi/Data or VPN, or wait 5-15 min`,
            originalUrl: `${this.baseUrl}/rate-limited.mp4`,
            headers: { "User-Agent": this.ua }
        };
    }

    checkHttpStatus(res, context, url) {
        if (res.statusCode === 429) {
            throw new Error(`Rate Limited (HTTP 429) on ${context} — switch Wi-Fi/Data, toggle VPN, or wait 5-15 min`);
        }
        if (res.statusCode !== 200) {
            throw new Error(`${context} HTTP ${res.statusCode} at ${url}`);
        }
    }

    extractCookies(headers, map) {
        const raw = this.getHeader(headers, "set-cookie");
        if (!raw) return;
        const entries = Array.isArray(raw)
            ? raw
            : String(raw).split(/\r?\n|,(?=\s*[A-Za-z0-9_\-]+=)/);
        for (let i = 0; i < entries.length; i++) {
            const pair = String(entries[i]).split(";")[0].trim();
            const eq = pair.indexOf("=");
            if (eq > 0) {
                const name = pair.substring(0, eq).trim();
                const val = pair.substring(eq + 1).trim();
                if (name) map[name] = val;
            }
        }
    }

    cookieHeader(map) {
        const parts = [];
        for (const k in map) {
            if (Object.prototype.hasOwnProperty.call(map, k)) parts.push(`${k}=${map[k]}`);
        }
        return parts.join("; ");
    }

    b64Decode(str) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const raw = String(str || "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
        let out = "", buf = 0, bits = 0;
        for (let i = 0; i < raw.length; i++) {
            const v = chars.indexOf(raw[i]);
            if (v === -1) continue;
            buf = (buf << 6) | v;
            bits += 6;
            if (bits >= 8) { bits -= 8; out += String.fromCharCode((buf >> bits) & 0xff); }
        }
        return out;
    }

    b64Bytes(str) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const raw = String(str || "").replace(/=+$/, "");
        const bytes = [];
        let buf = 0, bits = 0;
        for (let i = 0; i < raw.length; i++) {
            const v = chars.indexOf(raw[i]);
            if (v === -1) continue;
            buf = (buf << 6) | v;
            bits += 6;
            if (bits >= 8) { bits -= 8; bytes.push((buf >> bits) & 0xff); }
        }
        return bytes;
    }

    unpackPacker(html) {
        const m = String(html || "").match(/eval\s*\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)[\s\S]*?return p\s*\}\s*\(\s*'([\s\S]*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\s\S]*?)'\.split\('\|'\)/);
        if (!m) return "";
        let p = m[1];
        const a = parseInt(m[2], 10);
        const c = parseInt(m[3], 10);
        const k = m[4].split("|");
        const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const baseN = (num, b) => (num < b ? chars[num] : baseN(Math.floor(num / b), b) + chars[num % b]);
        for (let i = c - 1; i >= 0; i--) {
            if (k[i]) p = p.replace(new RegExp("\\b" + baseN(i, a) + "\\b", "g"), () => k[i]);
        }
        return p;
    }

    tierToRes(qKey) {
        const k = String(qKey || "").toUpperCase();
        if (k === "4K" || k === "UHD") return 2160;
        if (k === "FHD") return 1080;
        if (k === "HD") return 720;
        if (k === "SD") return 480;
        return 0;
    }

    parseExplicitRes(str) {
        const s = String(str || "");
        const pm = s.match(/(\d{3,4})\s*p\b/i);
        if (pm) return parseInt(pm[1], 10);
        if (/\b4k\b|\buhd\b/i.test(s)) return 2160;
        return 0;
    }

    parseHlsManifest(body, masterUrl, label, headersOut) {
        if (!body || !body.includes("#EXTM3U")) return [];

        const autoItem = {
            url: masterUrl,
            quality: `${label} - Auto`,
            originalUrl: masterUrl,
            headers: headersOut
        };
        if (!body.includes("#EXT-X-STREAM-INF:")) return [autoItem];

        const qIdx = masterUrl.indexOf("?");
        const cleanUrl = qIdx !== -1 ? masterUrl.substring(0, qIdx) : masterUrl;
        const masterBase = cleanUrl.substring(0, cleanUrl.lastIndexOf("/") + 1);
        const masterOrigin = this.getOrigin(masterUrl);
        const parts = body.split("#EXT-X-STREAM-INF:");
        const videos = [];
        const seenQ = {};

        for (let i = 1; i < parts.length; i++) {
            const part = parts[i];
            const resM = part.match(/RESOLUTION=\d+x(\d+)/i);
            const bwM = part.match(/BANDWIDTH=(\d+)/i);
            let resLabel = "Video";
            if (resM) {
                resLabel = `${resM[1]}p`;
            } else if (bwM) {
                const bw = parseInt(bwM[1], 10);
                resLabel = bw >= 2500000 ? "1080p" : (bw >= 1000000 ? "720p" : (bw >= 500000 ? "480p" : "360p"));
            }

            const lines = part.split(/\r?\n/);
            let subPath = "";
            for (let j = 1; j < lines.length; j++) {
                const line = lines[j].trim();
                if (line && !line.startsWith("#")) { subPath = line; break; }
            }
            if (!subPath || seenQ[resLabel]) continue;
            seenQ[resLabel] = true;

            let vUrl = subPath;
            if (!vUrl.startsWith("http")) {
                vUrl = vUrl.startsWith("/") ? (masterOrigin + vUrl) : (masterBase + vUrl);
            }
            videos.push({
                url: vUrl,
                quality: `${label} - ${resLabel}`,
                originalUrl: vUrl,
                headers: headersOut
            });
        }

        return videos.length > 0 ? videos : [autoItem];
    }

    async expandHls(masterUrl, label, fetchHeaders, playHeaders, timeoutMs) {
        const client = new Client();
        const call = await this.withTimeout(
            this.safeGet(client, masterUrl, fetchHeaders || { "User-Agent": this.ua, "Accept": "*/*" }),
            timeoutMs || 5000,
            { ok: false, error: "timeout" }
        );
        if (!call.ok || !call.res || call.res.statusCode !== 200) return [];
        const headersOut = playHeaders || fetchHeaders || { "User-Agent": this.ua };
        return this.parseHlsManifest(call.res.body || "", masterUrl, label, headersOut);
    }

    parseCards(doc) {
        const list = [];
        const seen = {};
        let cards = doc.select("div[data-preview-card] > a[href]");
        if (!cards || cards.length === 0) {
            cards = doc.select('a[href*="/anime/"], a[href*="/movie/"]');
        }
        for (const card of cards) {
            const link = this.absUrl(card.getHref || card.attr("href") || "");
            if (!link || seen[link]) continue;
            const titleEl = card.selectFirst("h3");
            const imgEl = card.selectFirst("img");
            const name = (titleEl ? titleEl.text.trim() : "") || (imgEl ? (imgEl.attr("alt") || "").trim() : "");
            const imageUrl = imgEl ? this.absUrl(imgEl.getSrc || imgEl.attr("src") || "") : "";
            if (name) {
                seen[link] = true;
                list.push({ name, link, imageUrl });
            }
        }
        return list;
    }

    async getPopular(page) {
        return await this.browse(page, []);
    }

    async browse(page, filters) {
        let listing = "browse";
        if (filters && filters.length > 0 && filters[0].state > 0 && filters[0].values && filters[0].values[filters[0].state]) {
            if (filters[0].values[filters[0].state].value === "movies") listing = "movies";
        }
        const url = `${this.baseUrl}/${listing}/page/${page}`;
        const res = await new Client().get(url, this.getHeaders(url));
        this.checkHttpStatus(res, "Browse", url);
        const doc = new Document(res.body);
        const hasNextPage = doc.selectFirst(`a[rel="next"], a[href*="page/${page + 1}"], a[href*="page=${page + 1}"]`) !== null ||
            (res.body.includes('wire:click="nextPage"') && !res.body.includes('wire:click="nextPage" disabled'));
        return { list: this.parseCards(doc), hasNextPage };
    }

    async getLatestUpdates(page) {
        const url = `${this.baseUrl}/new-episodes?page=${page}`;
        const hdrs = this.baseHeaders(`${this.baseUrl}/`);
        hdrs["Accept"] = "application/json, text/plain, */*";
        hdrs["X-Requested-With"] = "XMLHttpRequest";
        const res = await new Client().get(url, hdrs);
        this.checkHttpStatus(res, "Latest", url);
        const data = JSON.parse(res.body);
        const doc = new Document(data.html || "");
        const list = [];
        const seen = {};
        for (const el of doc.select('a[href*="/watch/"]')) {
            const abs = this.absUrl(el.getHref || el.attr("href") || "");
            const m = abs.match(/\/watch\/([^\/\?#]+)(?:\/([^\/\?#]+))?/);
            if (!m) continue;
            const link = (m[1] === "movie" && m[2]) ? `${this.baseUrl}/movie/${m[2]}` : `${this.baseUrl}/anime/${m[1]}`;
            if (seen[link]) continue;
            seen[link] = true;
            const titleEl = el.selectFirst("h3");
            const imgEl = el.selectFirst("img");
            const name = (titleEl ? titleEl.text.trim() : "") || (imgEl ? (imgEl.attr("alt") || "").trim() : "");
            const imageUrl = imgEl ? this.absUrl(imgEl.getSrc || imgEl.attr("src") || "") : "";
            if (name && link) list.push({ name, link, imageUrl });
        }
        return { list, hasNextPage: Boolean(data.hasOlder) };
    }

    async search(query, page, filters) {
        const q = String(query || "").trim();
        if (!q) return await this.browse(page, filters);
        const url = `${this.baseUrl}/search?q=${encodeURIComponent(q)}&page=${page}`;
        const res = await new Client().get(url, this.getHeaders(url));
        this.checkHttpStatus(res, "Search", url);
        const doc = new Document(res.body);
        const hasNextPage = doc.selectFirst(`a[href*="page=${page + 1}"], a[href*="page/${page + 1}"]`) !== null;
        return { list: this.parseCards(doc), hasNextPage };
    }

    async getDetail(url) {
        const targetUrl = this.absUrl(url);
        if (!targetUrl) throw new Error(`Invalid detail URL: "${url}"`);
        const res = await new Client().get(targetUrl, this.getHeaders(targetUrl));
        this.checkHttpStatus(res, "Detail", targetUrl);

        const doc = new Document(res.body);
        const isMovie = targetUrl.includes("/movie/");
        const titleEl = doc.selectFirst("h1");
        const name = titleEl ? titleEl.text.trim() : "";
        const posterEl = doc.selectFirst('img[src*="posters"]');
        const ogImgEl = doc.selectFirst('meta[property="og:image"]');
        const imageUrl = posterEl
            ? this.absUrl(posterEl.getSrc || posterEl.attr("src") || "")
            : (ogImgEl ? this.absUrl(ogImgEl.attr("content") || "") : "");
        const descEl = doc.selectFirst("p.leading-relaxed");
        const description = descEl ? descEl.text.trim() : "";

        const genres = [];
        for (const el of doc.select("span.rounded-full")) {
            const g = el.text.trim();
            if (g && !/\d+\s*حلقة/.test(g) && genres.indexOf(g) === -1) genres.push(g);
        }

        let status = isMovie ? 1 : 5;
        if (!isMovie) {
            for (const badge of doc.select("span.bg-neutral-800")) {
                const txt = badge.text.trim();
                if (txt.includes("مستمر") || txt.includes("يعرض")) { status = 0; break; }
                if (txt.includes("مكتمل") || txt.includes("منتهي")) { status = 1; break; }
            }
        }

        const chapters = [];
        const epBox = doc.selectFirst("div[data-episode-list]");
        if (epBox) {
            const seen = {};
            for (const el of epBox.select('a[href*="/watch/"]')) {
                const epUrl = this.absUrl(el.getHref || el.attr("href") || "");
                if (!epUrl || seen[epUrl]) continue;
                seen[epUrl] = true;
                const num = (epUrl.match(/\/([^\/\?#]+)$/) || ["", ""])[1];
                chapters.push({ name: el.text.includes("فيلر") ? `الحلقة ${num} (فيلر)` : `الحلقة ${num}`, url: epUrl });
            }
        }
        if (chapters.length === 0) {
            const mov = doc.selectFirst('a[href*="/watch/movie/"], a[href*="/watch/"]');
            if (mov) {
                const movUrl = this.absUrl(mov.getHref || mov.attr("href") || "");
                if (movUrl) chapters.push({ name: "فيلم", url: movUrl });
            }
        }
        chapters.reverse();

        return { name, link: targetUrl, imageUrl, description, genre: genres, status, chapters };
    }

    async getVideoList(url) {
        const diag = [];
        try {
            const watchUrl = this.absUrl(url);
            if (!watchUrl) return [this.diagRow(`Bad URL: ${url}`, 0)];

            const trySession = async (useDart) => {
                const mode = useDart ? "dart" : "rhttp";
                let client;
                try {
                    client = useDart ? new Client({ "useDartHttpClient": true }) : new Client();
                } catch (e) {
                    return { ok: false, note: `ctor(${mode}):${String(e).substring(0, 60)}` };
                }
                const noRedir = this.makeNoRedirClient(useDart) || client;

                const cookies = {};
                const watchHdrs = this.baseHeaders(`${this.baseUrl}/`);
                watchHdrs["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
                watchHdrs["Sec-Fetch-Dest"] = "document";
                watchHdrs["Sec-Fetch-Mode"] = "navigate";
                watchHdrs["Sec-Fetch-Site"] = "same-origin";
                watchHdrs["Sec-Fetch-User"] = "?1";

                const wCall = await this.safeGet(client, watchUrl, watchHdrs);
                if (!wCall.ok) return { ok: false, note: `watchErr(${mode}):${wCall.error}` };
                if (wCall.res.statusCode === 429) {
                    return { ok: false, rateLimited: true, stage: "watch page" };
                }
                if (wCall.res.statusCode !== 200) {
                    return { ok: false, note: `watchHTTP=${wCall.res.statusCode}(${mode})` };
                }
                this.extractCookies(wCall.res.headers, cookies);

                const html = wCall.res.body || "";
                const doc = new Document(html);
                const csrfEl = doc.selectFirst('meta[name="csrf-token"]');
                const csrf = csrfEl ? csrfEl.attr("content") : "";
                if (!csrf) return { ok: false, note: `noCSRF(${mode})` };

                const sm = html.match(/sourcesUrl\s*:\s*(?:'([^']+)'|"([^"]+)"|&quot;([^&]+)&quot;|&#0*39;([^&]+)&#0*39;)/);
                const rawSrc = sm ? (sm[1] || sm[2] || sm[3] || sm[4] || "").replace(/\\\//g, "/").trim() : "";
                const fallbackPath = watchUrl.replace(this.baseUrl, "").replace(/\/+$/, "") + "/sources";
                const sourcesUrl = this.absUrl(rawSrc || fallbackPath);
                const fetchSite = this.getOrigin(sourcesUrl) === this.getOrigin(this.baseUrl) ? "same-origin" : "cross-site";

                const makeCorsHeaders = (withManualCookie, siteVal) => {
                    const h = this.baseHeaders(watchUrl);
                    h["Origin"] = this.baseUrl;
                    h["X-CSRF-TOKEN"] = csrf;
                    h["Accept"] = "application/json, text/plain, */*";
                    h["Sec-Fetch-Dest"] = "empty";
                    h["Sec-Fetch-Mode"] = "cors";
                    h["Sec-Fetch-Site"] = siteVal || "same-origin";
                    if (withManualCookie) {
                        const ck = this.cookieHeader(cookies);
                        if (ck) h["Cookie"] = ck;
                    }
                    return h;
                };

                const attempts = [
                    { manual: true, body: "" },
                    { manual: false, body: "" },
                    { manual: true, body: {} }
                ];
                let sRes = null, useManual = true, postBody = "";
                const errs = [];
                for (const a of attempts) {
                    const p = await this.safePost(client, sourcesUrl, makeCorsHeaders(a.manual, fetchSite), a.body);
                    if (p.ok && p.res.statusCode === 429) {
                        return { ok: false, rateLimited: true, stage: "/sources" };
                    }
                    if (p.ok && p.res.statusCode === 200) {
                        sRes = p.res;
                        useManual = a.manual;
                        postBody = a.body;
                        break;
                    }
                    errs.push(`${a.manual ? "M" : "N"}=${p.ok ? p.res.statusCode : p.error}`);
                }

                if (!sRes) {
                    const shortPath = sourcesUrl.replace(this.baseUrl, "");
                    return { ok: false, note: `srcFail(${mode},ck=${Object.keys(cookies).length},p=${shortPath}):${errs.join(",")}` };
                }

                this.extractCookies(sRes.headers, cookies);
                return { ok: true, mode, client, noRedir, cookies, useManual, postBody, makeCorsHeaders, body: sRes.body || "" };
            };

            let sess = await trySession(false);
            if (sess.rateLimited) {
                return [this.rateLimitRow(sess.stage)];
            }
            if (!sess.ok) {
                diag.push(sess.note);
                sess = await trySession(true);
                if (sess.rateLimited) {
                    return [this.rateLimitRow(sess.stage)];
                }
            }
            if (!sess.ok) {
                diag.push(sess.note);
                return diag.map((d, i) => this.diagRow(d, i));
            }

            const dartNoRedir = this.makeNoRedirClient(true);

            let data;
            try { data = JSON.parse(sess.body); } catch (e) {
                return [this.diagRow(`nonJSON(${sess.mode}): ${sess.body.substring(0, 80)}`, 0)];
            }
            if (data && data.data && !data.players && !data.streams && !data.downloads && !data.files) {
                data = data.data;
            }

            let prefQ = "FHD", prefS = "Any Server", skipHgcloud = true, debugOn = false;
            try {
                const p = new SharedPreferences();
                prefQ = p.get("pref_quality") || "FHD";
                prefS = p.get("pref_server") || "Any Server";

                // Default to true when untouched (null/undefined); only disable on explicit false/off
                const rawSkip = p.get("pref_skip_hgcloud");
                if (rawSkip === false || String(rawSkip || "").toLowerCase() === "false" || String(rawSkip || "").toLowerCase() === "off") {
                    skipHgcloud = false;
                }

                const rawDbg = p.get("pref_debug");
                debugOn = rawDbg === true || String(rawDbg || "").toLowerCase() === "true" || String(rawDbg || "").toLowerCase() === "on";
            } catch (e) {}

            // Explicit Hgcloud preference overrides Skip Hgcloud so future app updates can be tested cleanly
            if (prefS.toLowerCase().includes("hgcloud")) {
                skipHgcloud = false;
            }

            const bestByServer = {};
            const bonusDownloads = [];
            const fallbackLow = [];
            const backup4Shared = [];
            const prefQLow = prefQ.toLowerCase();
            const prefResTarget = prefQLow === "4k" ? 2160 : (prefQLow === "fhd" ? 1080 : (prefQLow === "hd" ? 720 : 0));

            const hosterReliability = (low) => {
                if (low.includes("videa")) return 100;
                if (low.includes("mp4upload")) return 95;
                if (low.includes("ok")) return 90;
                if (low.includes("dailymotion")) return 85;
                if (low.includes("yona")) return 80;
                if (low.includes("dood") || low.includes("streamtape")) return 70;
                if (low.includes("hgcloud") || low.includes("streamwish")) return 40;
                return 50;
            };

            const buildMeta = (src, qKey, isDl) => {
                const raw = String(src.label || (isDl ? "Download" : "Stream"));
                const low = raw.toLowerCase();
                let displayName = raw.charAt(0).toUpperCase() + raw.slice(1);
                if (low.includes("mp4upload")) displayName = "Mp4Upload";
                else if (low.includes("hgcloud")) displayName = "Hgcloud";
                else if (low.includes("videa")) displayName = "Videa";
                else if (low.includes("ok.ru") || low === "ok") displayName = "Ok.ru";
                else if (low.includes("4shared")) displayName = "4Shared";

                let key = low.replace(/[^a-z0-9]/g, "");
                if (src.version === "dub") {
                    displayName += " (مدبلج)";
                    key += "_dub";
                }
                if (src.lang && src.lang !== "jp") {
                    const langUp = String(src.lang).toUpperCase();
                    displayName += ` [${langUp}]`;
                    key += `_${langUp.toLowerCase()}`;
                }

                const tierRes = this.tierToRes(qKey);
                let prefBonus = 0;
                if (prefResTarget > 0 && tierRes === prefResTarget) prefBonus += 500;
                if (prefS !== "Any Server" && displayName.toLowerCase().includes(prefS.toLowerCase())) prefBonus += 2000;

                return {
                    token: String(src.token),
                    download: isDl,
                    tierKey: qKey,
                    tierRes,
                    serverKey: key,
                    displayName,
                    label: `${displayName} - ${qKey}`,
                    prio: prefBonus + tierRes + hosterReliability(low),
                    rel: hosterReliability(low)
                };
            };

            const playersObj = data.players || data.streams || {};
            for (const q in playersObj) {
                if (!Array.isArray(playersObj[q])) continue;
                const qKey = String(q).toUpperCase();
                for (const s of playersObj[q]) {
                    if (!s || !s.token) continue;
                    const low = String(s.label || "").toLowerCase();
                    if (low.includes("mega")) continue;
                    if (skipHgcloud && (low.includes("hgcloud") || low.includes("hglink"))) continue;

                    const item = buildMeta(s, qKey, false);
                    if (low.includes("4shared")) {
                        backup4Shared.push(item);
                        continue;
                    }
                    if (item.tierRes > 0 && item.tierRes < 720) {
                        fallbackLow.push(item);
                        continue;
                    }
                    if (!bestByServer[item.serverKey] || item.prio > bestByServer[item.serverKey].prio) {
                        bestByServer[item.serverKey] = item;
                    }
                }
            }

            const dlObj = data.downloads || data.files || {};
            for (const q in dlObj) {
                if (!Array.isArray(dlObj[q])) continue;
                const qKey = String(q).toUpperCase();
                const tRes = this.tierToRes(qKey);
                if (tRes < 720) continue;
                for (const s of dlObj[q]) {
                    if (!s || !s.token) continue;
                    const low = String(s.label || "").toLowerCase();
                    if (!low.includes("mp4upload")) continue;
                    const item = buildMeta(s, qKey, true);
                    if (!bestByServer[item.serverKey]) {
                        bestByServer[item.serverKey] = item;
                    } else if (item.tierRes > bestByServer[item.serverKey].tierRes) {
                        bonusDownloads.push(item);
                    }
                }
            }

            const uniqueList = [];
            for (const k in bestByServer) {
                uniqueList.push(bestByServer[k]);
            }
            uniqueList.sort((a, b) => {
                const aPref = (prefS !== "Any Server" && a.displayName.toLowerCase().includes(prefS.toLowerCase())) ? 1 : 0;
                const bPref = (prefS !== "Any Server" && b.displayName.toLowerCase().includes(prefS.toLowerCase())) ? 1 : 0;
                if (aPref !== bPref) return bPref - aPref;
                if (b.rel !== a.rel) return b.rel - a.rel;
                return b.tierRes - a.tierRes;
            });

            const selected = uniqueList.slice(0, 5);
            if (selected.length < 5 && bonusDownloads.length > 0) {
                bonusDownloads.sort((a, b) => b.tierRes - a.tierRes);
                selected.push(bonusDownloads[0]);
            }

            if (selected.length === 0) {
                fallbackLow.sort((a, b) => b.tierRes - a.tierRes || b.rel - a.rel);
                for (let i = 0; i < fallbackLow.length && selected.length < 3; i++) selected.push(fallbackLow[i]);
            }
            if (selected.length === 0 && backup4Shared.length > 0) {
                backup4Shared.sort((a, b) => b.tierRes - a.tierRes);
                selected.push(backup4Shared[0]);
            }

            if (selected.length === 0) {
                return [this.diagRow(`0 playable tokens (${sess.mode}) keys=${Object.keys(data || {}).join(",")}`, 0)];
            }
            diag.push(`ok(${sess.mode}) skipHg=${skipHgcloud ? 1 : 0} sel=${selected.map((x) => x.label).join("|")}`);

            const targets = [];
            let hitRateLimit = false;
            for (let idx = 0; idx < selected.length; idx++) {
                const item = selected[idx];
                if (idx > 0) await this.sleep(1800);

                const kind = item.download ? "download" : "stream";
                const authUrl = `${this.baseUrl}/watch/${kind}-source/${item.token}`;
                const uCall = await this.safePost(
                    sess.client,
                    authUrl,
                    sess.makeCorsHeaders(sess.useManual, "same-origin"),
                    sess.postBody
                );
                if (uCall.ok && uCall.res.statusCode === 429) {
                    diag.push(`${item.displayName}: u=429 (stopped)`);
                    hitRateLimit = true;
                    break;
                }
                if (!uCall.ok || (uCall.res.statusCode !== 200 && uCall.res.statusCode !== 204)) {
                    diag.push(`${item.displayName}: u=${uCall.ok ? uCall.res.statusCode : uCall.error}`);
                    continue;
                }
                this.extractCookies(uCall.res.headers, sess.cookies);

                const gUrl = `${this.baseUrl}/watch/${kind}-gate/${item.token}`;
                const gHdrs = this.baseHeaders(null);
                gHdrs["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
                gHdrs["Sec-Fetch-Dest"] = item.download ? "document" : "iframe";
                gHdrs["Sec-Fetch-Mode"] = "navigate";
                gHdrs["Sec-Fetch-Site"] = "same-origin";
                const ck = this.cookieHeader(sess.cookies);
                if (ck) gHdrs["Cookie"] = ck;

                const isOkGate = (c) => c && c.ok && (
                    c.res.statusCode === 301 || c.res.statusCode === 302 ||
                    c.res.statusCode === 303 || c.res.statusCode === 307 ||
                    c.res.statusCode === 308 || c.res.statusCode === 200
                );

                let gCall = null;
                if (dartNoRedir) {
                    const dCall = await this.safeGet(dartNoRedir, gUrl, gHdrs);
                    if (dCall.ok && dCall.res.statusCode === 429) {
                        diag.push(`${item.displayName}: gate=429 (stopped)`);
                        hitRateLimit = true;
                        break;
                    }
                    if (isOkGate(dCall)) gCall = dCall;
                }
                if (!gCall) {
                    const rCall = await this.safeGet(sess.noRedir, gUrl, gHdrs);
                    if (rCall.ok && rCall.res.statusCode === 429) {
                        diag.push(`${item.displayName}: gate=429 (stopped)`);
                        hitRateLimit = true;
                        break;
                    }
                    if (rCall.ok) {
                        gCall = rCall;
                    } else if (sess.noRedir !== sess.client) {
                        const fCall = await this.safeGet(sess.client, gUrl, gHdrs);
                        if (fCall.ok && fCall.res.statusCode === 429) {
                            diag.push(`${item.displayName}: gate=429 (stopped)`);
                            hitRateLimit = true;
                            break;
                        }
                        if (fCall.ok) gCall = fCall;
                    }
                }
                if (!gCall || !gCall.ok) {
                    diag.push(`${item.displayName}: gate failed`);
                    continue;
                }

                const gRes = gCall.res;
                const loc = this.getHeader(gRes.headers, "location");
                const finalU = this.getResUrl(gRes);
                const gBody = gRes.body || "";

                let hosterUrl = loc ? this.absUrl(loc) : "";
                if (!hosterUrl && finalU && !finalU.includes("/watch/")) {
                    hosterUrl = this.absUrl(finalU);
                }

                const isKnownBody = gBody.includes("_xt") || gBody.includes("mp4upload.com") ||
                    gBody.includes("go_to_player(") || gBody.includes("4shared.com");
                if (!hosterUrl && gBody && !isKnownBody) {
                    const ifrEl = new Document(gBody).selectFirst("iframe[src], iframe[data-src]");
                    if (ifrEl) {
                        const rawIfr = this.absUrl(ifrEl.attr("src") || ifrEl.attr("data-src") || "");
                        if (rawIfr && !/googletagmanager|doubleclick|googlesyndication/i.test(rawIfr)) {
                            hosterUrl = rawIfr;
                        }
                    }
                }

                targets.push({
                    hosterUrl,
                    body: gBody,
                    finalU: finalU || hosterUrl || gUrl,
                    meta: item,
                    status: gRes.statusCode
                });
            }

            if (targets.length === 0 && hitRateLimit) {
                return [this.rateLimitRow("server unlock")];
            }

            const extracted = await Promise.all(targets.map((t) => this.withTimeout((async () => {
                let out = [];
                if (t.hosterUrl && !t.hosterUrl.includes("/watch/")) {
                    out = await this.extractHoster(t.hosterUrl, t.meta.displayName);
                }
                if ((!out || out.length === 0) && t.body) {
                    out = await this.extractFromBody(t.body, t.finalU, t.meta.displayName);
                }
                const list = Array.isArray(out) ? out : [];
                if (debugOn) {
                    const isSpinner = !t.hosterUrl && t.body.includes("<title>Loading...</title>") && t.body.includes("/main.js");
                    const note = isSpinner ? "hgcloud spinner (redirect hidden by app)" : `g=${t.status} h=${t.hosterUrl ? this.getHost(t.hosterUrl) : "body"} ext=${list.length}`;
                    diag.push(`${t.meta.displayName}: ${note}`);
                }
                return list.map((v) => {
                    if (!v || !v.url) return null;
                    const explicitRes = this.parseExplicitRes(v.quality);
                    const resNum = explicitRes > 0 ? explicitRes : t.meta.tierRes;
                    const is4s = String(v.quality || "").toLowerCase().includes("4shared") || String(v.url).includes("4shared.com");
                    const resTag = is4s ? "480p (Preview)" : (explicitRes > 0 ? `${explicitRes}p` : (t.meta.tierRes > 0 ? `${t.meta.tierRes}p` : "Auto"));
                    return {
                        video: {
                            url: v.url,
                            quality: `${t.meta.displayName} - ${resTag}`,
                            originalUrl: v.originalUrl || v.url,
                            headers: v.headers || { "User-Agent": this.ua }
                        },
                        serverKey: t.meta.serverKey,
                        displayName: t.meta.displayName,
                        resNum: is4s ? 480 : resNum,
                        explicitRes,
                        is4s,
                        rel: t.meta.rel
                    };
                }).filter(Boolean);
            })(), 12000, [])));

            const allEntries = [];
            const seenUrl = {};
            for (const grp of extracted) {
                if (!Array.isArray(grp)) continue;
                for (const entry of grp) {
                    if (seenUrl[entry.video.url]) continue;
                    seenUrl[entry.video.url] = true;
                    allEntries.push(entry);
                }
            }

            if (allEntries.length === 0) {
                if (hitRateLimit) return [this.rateLimitRow("server unlock")];
                return diag.slice(0, 6).map((d, i) => this.diagRow(d, i));
            }

            const hdPlus = allEntries.filter((e) => !e.is4s && (e.resNum === 0 || e.resNum >= 720));
            const pool = hdPlus.length > 0 ? hdPlus : allEntries;

            const byServer = {};
            for (const e of pool) {
                if (!byServer[e.serverKey]) {
                    byServer[e.serverKey] = [e];
                } else {
                    byServer[e.serverKey].push(e);
                }
            }

            const finalEntries = [];
            for (const sk in byServer) {
                const group = byServer[sk];
                group.sort((a, b) => {
                    if (prefResTarget > 0) {
                        const aMatch = a.resNum === prefResTarget ? 1 : 0;
                        const bMatch = b.resNum === prefResTarget ? 1 : 0;
                        if (aMatch !== bMatch) return bMatch - aMatch;
                    }
                    if (b.resNum !== a.resNum) return b.resNum - a.resNum;
                    return b.explicitRes - a.explicitRes;
                });
                finalEntries.push(group[0]);
            }

            finalEntries.sort((a, b) => {
                if (a.is4s !== b.is4s) return a.is4s ? 1 : -1;
                const aPref = (prefS !== "Any Server" && a.displayName.toLowerCase().includes(prefS.toLowerCase())) ? 1 : 0;
                const bPref = (prefS !== "Any Server" && b.displayName.toLowerCase().includes(prefS.toLowerCase())) ? 1 : 0;
                if (aPref !== bPref) return bPref - aPref;
                if (prefResTarget > 0) {
                    const aMatch = a.resNum === prefResTarget ? 1 : 0;
                    const bMatch = b.resNum === prefResTarget ? 1 : 0;
                    if (aMatch !== bMatch) return bMatch - aMatch;
                }
                if (b.resNum !== a.resNum) return b.resNum - a.resNum;
                return b.rel - a.rel;
            });

            const outVideos = finalEntries.map((e) => e.video);
            if (debugOn) {
                for (let i = 0; i < diag.length && i < 6; i++) {
                    outVideos.push(this.diagRow(diag[i], i));
                }
            }
            return outVideos;
        } catch (err) {
            return [this.diagRow(`FATAL: ${String(err).substring(0, 120)}`, 0)];
        }
    }

    async extractHoster(url, label) {
        const host = this.getHost(url);
        const wish = ["streamwish", "hgcloud.to", "hglink.to", "hgplaycdn.com", "hglamioz.com", "niramirus.com", "playnixes.com", "medixiru.com", "hanerix.com", "audinifer.com", "vibuxer.com", "masukestin.com", "cavanhabg.com", "dhcplay.com", "lulustream", "lulu"];
        try {
            if (/^dc\d+\.4shared\.com$/i.test(host) || (host.includes("4shared") && (url.includes("/download/") || url.includes("/img/")))) {
                return [{ url, quality: "4Shared - 480p (Preview)", originalUrl: url, headers: { "User-Agent": this.ua } }];
            }
            if (host.includes("yonaplay")) return await this.extractYonaplay(url, label);
            for (const w of wish) {
                if (host.includes(w) || url.includes(w)) {
                    const norm = url
                        .replace("hgcloud.to", "hgplaycdn.com")
                        .replace("hglink.to", "hgplaycdn.com")
                        .replace("streamwish.to", "hgplaycdn.com")
                        .replace("streamwish.com", "hgplaycdn.com")
                        .replace("lulustream.com", "hgplaycdn.com");
                    return await this.extractStreamWish(norm, label);
                }
            }
            if (host.includes("mp4upload")) return await this.extractMp4Upload(url, label);
            if (host.includes("videa.hu") || host.includes("videakid.hu")) return await this.extractVidea(url, label);
            if (host.includes("dailymotion") || host.includes("dai.ly")) return await this.extractDailymotion(url, label);
            if (host.includes("ok.ru") || host.includes("odnoklassniki")) return await this.extractOkru(url, label);
            if (host.includes("4shared")) return await this.extractFourShared(url, label);
            if (host.includes("mediafire")) return await this.extractMediafire(url, label);
            if (/dood|ds2play|d000d/i.test(host)) return await this.extractDood(url, label);
            if (host.includes("streamtape") || host.includes("strtape")) return await this.extractStreamtape(url, label);
            if (url.includes(".m3u8")) {
                return await this.expandHls(url, label, this.getHeaders(url), { "User-Agent": this.ua }, 5000);
            }
            if (url.includes(".mp4") || url.includes(".mkv")) {
                return [{ url, quality: label, originalUrl: url, headers: this.getHeaders(url) }];
            }
            const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
            if (c.ok && c.res.statusCode === 200 && c.res.body) {
                return await this.extractFromBody(c.res.body, this.getResUrl(c.res) || url, label);
            }
        } catch (e) {}
        return [];
    }

    async extractFromBody(html, pageUrl, label) {
        if (!html || typeof html !== "string") return [];
        if (html.includes("<title>Loading...</title>") && html.includes("/main.js")) return [];
        if (html.includes("go_to_player(")) return await this.parseYonaplay(html, label);
        if (html.includes('id="downloadButton"') && html.includes("mediafire")) return this.parseMediafire(html, label);

        if (html.includes("mp4upload.com") || html.includes("player.src(")) {
            const r = this.parseMp4Upload(html, label);
            if (r.length) return r;
            const idM = html.match(/embed-([a-zA-Z0-9]{8,})\.html/)
                || html.match(/data-code=["']([a-zA-Z0-9]{8,})["']/)
                || html.match(/name=["']id["'][^>]*value=["']([a-zA-Z0-9]{8,})["']/);
            if (idM) {
                const sub = await this.extractMp4Upload(`https://www.mp4upload.com/embed-${idM[1]}.html`, label);
                if (sub.length) return sub;
            }
        }

        if (html.includes("_xt")) {
            const vm = html.match(/var\s+vcode\s*=\s*["']([A-Za-z0-9_-]{8,})["']/)
                || (pageUrl + " " + html).match(/(?:[?&]v=|player\/v\/|videok\/[^\s"'<>]+-)([A-Za-z0-9_-]{10,})/);
            if (vm) {
                const r = await this.parseVidea(html, vm[1], label);
                if (r.length) return r;
            }
        }

        if (/eval\s*\(\s*function\s*\(\s*p\s*,\s*a\s*,\s*c\s*,\s*k\s*,\s*e\s*,\s*[dr]\s*\)/.test(html)) {
            const r = await this.parseStreamWish(html, pageUrl, label);
            if (r.length) return r;
        }

        if (html.includes("ondemandHls") || html.includes("hlsManifestUrl")) {
            const r = await this.parseOkru(html, label);
            if (r.length) return r;
        }
        if (html.includes("robotlink")) {
            const r = this.parseStreamtape(html, label);
            if (r.length) return r;
        }

        const redirM = html.match(/(?:window\.location(?:\.href)?\s*=\s*|location\.replace\s*\(\s*|http-equiv=["']refresh["'][^>]*url=)["']?(https?:\/\/[^"'\s<>]+)/i);
        if (redirM && !redirM[1].includes("/watch/")) {
            return await this.extractHoster(redirM[1], label);
        }

        const srcM = html.match(/<(?:source|video)[^>]*src=["'](https?:\/\/[^"']+)["']/i);
        if (srcM) {
            const u = srcM[1];
            const is4s = u.includes("4shared.com");
            const isMp4u = u.includes("mp4upload.com");
            return [{
                url: u,
                quality: is4s ? "4Shared - 480p (Preview)" : label,
                originalUrl: u,
                headers: isMp4u ? { "User-Agent": this.ua, "Referer": "https://www.mp4upload.com/" } : { "User-Agent": this.ua }
            }];
        }

        const dm = html.replace(/\\\//g, "/").match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i);
        if (dm && !/\.vtt|\.srt|trailer|promo|ads/i.test(dm[0])) {
            if (dm[0].includes(".m3u8")) {
                return await this.expandHls(dm[0], label, { "User-Agent": this.ua, "Referer": pageUrl || `${this.baseUrl}/` }, { "User-Agent": this.ua }, 5000);
            }
            return [{ url: dm[0], quality: label, originalUrl: dm[0], headers: { "User-Agent": this.ua, "Referer": pageUrl || `${this.baseUrl}/` } }];
        }
        return [];
    }

    async extractYonaplay(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        return (c.ok && c.res.statusCode === 200) ? await this.parseYonaplay(c.res.body, label) : [];
    }

    async parseYonaplay(html, label) {
        const matches = html.match(/go_to_player\('([^']+)'\)/g) || [];
        for (const m of matches) {
            const raw = m.match(/go_to_player\('([^']+)'\)/)[1];
            let sub = raw;
            if (!raw.startsWith("http") && !raw.startsWith("//")) {
                const dec = this.b64Decode(raw);
                if (dec.startsWith("http") || dec.startsWith("//")) sub = dec;
            }
            if (sub.startsWith("//")) sub = "https:" + sub;
            if (!sub.startsWith("http")) continue;
            const out = await this.extractHoster(sub, label);
            if (out && out.length) return out;
        }
        return [];
    }

    async extractStreamWish(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        return (c.ok && c.res.statusCode === 200) ? await this.parseStreamWish(c.res.body, this.getResUrl(c.res) || url, label) : [];
    }

    async parseStreamWish(html, pageUrl, label) {
        const p = this.unpackPacker(html);
        if (!p) return [];

        const candidates = [];
        const idx = p.indexOf("links=");
        if (idx !== -1) {
            const start = p.indexOf("{", idx);
            let depth = 0, end = -1;
            for (let i = start; i < p.length; i++) {
                if (p[i] === "{") depth++;
                else if (p[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
            }
            if (end !== -1) {
                const block = p.substring(start, end + 1);
                try {
                    const obj = JSON.parse(block);
                    if (obj.hls2) candidates.push(obj.hls2);
                    if (obj.hls3) candidates.push(obj.hls3);
                    if (obj.hls4) candidates.push(obj.hls4);
                } catch (e) {
                    const keys = ["hls2", "hls3", "hls4"];
                    for (const key of keys) {
                        const rm = block.match(new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`, "i"));
                        if (rm) candidates.push(rm[1]);
                    }
                }
            }
        }
        const fm = p.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/);
        if (fm) candidates.push(fm[1]);
        if (candidates.length === 0) return [];

        const pHost = this.getHost(pageUrl) || "hgplaycdn.com";
        const plHdrs = {
            "User-Agent": this.ua,
            "Accept": "*/*",
            "Origin": `https://${pHost}`,
            "Referer": `https://${pHost}/`
        };

        const urls = [];
        const seen = {};
        for (let i = 0; i < candidates.length; i++) {
            let master = String(candidates[i] || "").replace(/\\\//g, "/");
            if (!master) continue;
            if (master.startsWith("/")) master = `https://${pHost}${master}`;
            if (seen[master]) continue;
            seen[master] = true;
            urls.push(master);
        }

        const results = await Promise.all(
            urls.map((master) => this.expandHls(master, label, plHdrs, plHdrs, 5000))
        );
        for (let i = 0; i < results.length; i++) {
            if (Array.isArray(results[i]) && results[i].length > 0) return results[i];
        }
        return [];
    }

    async extractMp4Upload(url, label) {
        let embedUrl = url;
        const idM = url.match(/mp4upload\.com\/(?:embed-)?([a-zA-Z0-9]+)(?:\.html)?/);
        if (idM) embedUrl = `https://www.mp4upload.com/embed-${idM[1]}.html`;

        const c = await this.safeGet(new Client(), embedUrl, { "User-Agent": this.ua, "Referer": "https://www.mp4upload.com/" });
        if (!c.ok || c.res.statusCode !== 200 || c.res.body.includes("File was deleted") || c.res.body.includes("File Not Found")) return [];
        return this.parseMp4Upload(c.res.body, label);
    }

    parseMp4Upload(html, label) {
        const hdrs = { "User-Agent": this.ua, "Referer": "https://www.mp4upload.com/" };
        let videoUrl = "";

        const vTag = html.match(/<video[^>]*src=["'](https?:\/\/[^"']+\.mp4[^"']*)["']/i);
        if (vTag) {
            videoUrl = vTag[1];
        } else {
            const vEl = new Document(html).selectFirst("video[src], source[src]");
            if (vEl) {
                const raw = vEl.attr("src") || "";
                if (raw.includes(".mp4")) videoUrl = raw;
            }
        }

        if (videoUrl) {
            const titleM = html.match(/<title[^>]*>([^<]+)<\/title>/i);
            const tStr = (titleM ? titleM[1] : "") + " " + label;
            let resTag = "";
            if (/1080|FHD/i.test(tStr)) resTag = "1080p";
            else if (/720|\bHD\b/i.test(tStr)) resTag = "720p";
            else if (/480|\bSD\b/i.test(tStr)) resTag = "480p";
            return [{
                url: videoUrl,
                quality: resTag ? `${label} - ${resTag}` : label,
                originalUrl: videoUrl,
                headers: hdrs
            }];
        }

        let script = this.unpackPacker(html);
        if (!script) {
            const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
            let m;
            while ((m = re.exec(html)) !== null) {
                if (m[1].includes("player.src(")) { script = m[1]; break; }
            }
        }
        if (!script) return [];
        const sm = script.match(/src\s*:\s*["']([^"']+)["']/);
        if (!sm) return [];
        const rm = script.match(/\bHEIGHT=(\d+)/i);
        return [{
            url: sm[1],
            quality: rm ? `${label} - ${rm[1]}p` : label,
            originalUrl: sm[1],
            headers: hdrs
        }];
    }

    async extractVidea(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (!c.ok || c.res.statusCode !== 200) return [];
        const vm = c.res.body.match(/var\s+vcode\s*=\s*["']([A-Za-z0-9_-]{8,})["']/)
            || url.match(/(?:[?&]v=|player\/v\/|videok\/[^\s"'<>]+-)([A-Za-z0-9_-]{10,})/);
        return vm ? await this.parseVidea(c.res.body, vm[1], label) : [];
    }

    async parseVidea(html, videoId, label) {
        const xt = html.match(/_xt\s*=\s*"([^"]+)"/);
        if (!xt) return [];
        const nonce = xt[1], l = nonce.substring(0, 32), s = nonce.substring(32);
        const secret = "xHb0ZvME5q8CBcoQi6AngerDu3FGO9fkUlwPmLVY_RTzj2hJIS4NasXWKy1td7p";
        let resStr = "";
        for (let i = 0; i < 32; i++) {
            const idx = secret.indexOf(l[i]);
            if (idx !== -1) resStr += s[i - (idx - 31)];
        }
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let seed = "";
        for (let i = 0; i < 8; i++) seed += chars.charAt(Math.floor(Math.random() * chars.length));
        const xCall = await this.safeGet(new Client(), `https://videa.hu/player/xml?v=${videoId}&_s=${seed}&_t=${resStr.substring(0, 16)}`, {
            "User-Agent": this.ua, "Referer": "https://videa.hu/"
        });
        if (!xCall.ok || xCall.res.statusCode !== 200) return [];
        let xml = xCall.res.body;
        if (!xml.startsWith("<?xml")) {
            const key = resStr.substring(16) + seed + (this.getHeader(xCall.res.headers, "x-videa-xs") || "");
            const cipher = this.b64Bytes(xml);
            const S = [];
            for (let i = 0; i < 256; i++) S[i] = i;
            let j = 0;
            for (let i = 0; i < 256; i++) {
                j = (j + S[i] + key.charCodeAt(i % key.length)) % 256;
                const t = S[i]; S[i] = S[j]; S[j] = t;
            }
            let i = 0, dec = "";
            j = 0;
            for (let m = 0; m < cipher.length; m++) {
                i = (i + 1) % 256; j = (j + S[i]) % 256;
                const t = S[i]; S[i] = S[j]; S[j] = t;
                dec += String.fromCharCode(S[(S[i] + S[j]) % 256] ^ cipher[m]);
            }
            xml = dec;
        }
        const out = [];
        const tagRe = /<video_source\s+([^>]*)>([\s\S]*?)<\/video_source>/g;
        let m;
        while ((m = tagRe.exec(xml)) !== null) {
            const attrs = m[1];
            let vu = m[2].trim();
            if (!vu) continue;
            if (vu.startsWith("//")) vu = "https:" + vu;
            const nm = attrs.match(/name="([^"]+)"/);
            const em = attrs.match(/exp="([^"]+)"/);
            const n = nm ? nm[1] : "Video";
            if (nm && em) {
                const hm = xml.match(new RegExp(`<hash_value_${n}>([^<]+)<\\/hash_value_${n}>`));
                if (hm) vu += (vu.includes("?") ? "&" : "?") + `md5=${hm[1].trim()}&expires=${em[1]}`;
            }
            out.push({
                url: vu,
                quality: `${label} - ${n}`,
                originalUrl: vu,
                headers: { "User-Agent": this.ua, "Referer": "https://videa.hu/" }
            });
        }
        return out;
    }

    async extractOkru(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": "https://ok.ru/" });
        return (c.ok && c.res.statusCode === 200) ? await this.parseOkru(c.res.body, label) : [];
    }

    async parseOkru(html, label) {
        const u = html.replace(/&quot;/g, '"').replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/\\"/g, '"');
        const out = [];
        const okHdrs = { "User-Agent": this.ua, "Referer": "https://ok.ru/" };
        const re = /"name"\s*:\s*"(full|hd|sd|low)"\s*,\s*"url"\s*:\s*"(https?:\/\/[^"]+)"/g;
        const map = { full: "1080p", hd: "720p", sd: "480p", low: "360p" };
        let m;
        while ((m = re.exec(u)) !== null) {
            out.push({ url: m[2], quality: `${label} - ${map[m[1]] || m[1]}`, originalUrl: m[2], headers: okHdrs });
        }
        if (out.length === 0) {
            const hm = u.match(/"(?:hlsManifestUrl|ondemandHls)"\s*:\s*"(https?:\/\/[^"]+)"/);
            if (hm) return await this.expandHls(hm[1], label, okHdrs, okHdrs, 5000);
        }
        return out;
    }

    async extractDailymotion(url, label) {
        const vm = url.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
        if (!vm) return [];
        const c = await this.safeGet(new Client(), `https://www.dailymotion.com/player/metadata/video/${vm[1]}`, {
            "User-Agent": this.ua, "Accept": "application/json"
        });
        if (!c.ok || c.res.statusCode !== 200) return [];
        try {
            const q = JSON.parse(c.res.body).qualities;
            const mu = q && q.auto && q.auto[0] && q.auto[0].url ? q.auto[0].url.replace(/\\\//g, "/") : "";
            if (!mu) return [];
            const dmHdrs = { "User-Agent": this.ua, "Referer": "https://www.dailymotion.com/" };
            return await this.expandHls(mu, label, dmHdrs, dmHdrs, 5000);
        } catch (e) {}
        return [];
    }

    async extractFourShared(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (!c.ok || c.res.statusCode !== 200) return [];
        const srcEl = new Document(c.res.body).selectFirst("source[src], video[src]");
        let vu = srcEl ? (srcEl.attr("src") || "") : "";
        if (!vu) {
            const m = c.res.body.match(/<source[^>]*src=["']([^"']+)["']/i);
            if (m) vu = m[1];
        }
        return vu ? [{ url: vu, quality: "4Shared - 480p (Preview)", originalUrl: vu, headers: { "User-Agent": this.ua } }] : [];
    }

    async extractMediafire(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua });
        return (c.ok && c.res.statusCode === 200) ? this.parseMediafire(c.res.body, label) : [];
    }

    parseMediafire(html, label) {
        const doc = new Document(html);
        const btn = doc.selectFirst("a#downloadButton") || doc.selectFirst('a[href*="download"]');
        const vu = btn ? (btn.getHref || btn.attr("href") || "") : "";
        if (!vu || /\.(?:zip|rar|7z)(?:[/?#]|$)/i.test(vu)) return [];
        return [{ url: vu, quality: label, originalUrl: vu, headers: { "User-Agent": this.ua } }];
    }

    async extractDood(url, label) {
        const client = new Client();
        const c = await this.safeGet(client, url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (!c.ok || c.res.statusCode !== 200) return [];
        const md5 = c.res.body.match(/\/pass_md5\/[^'"\s]+/);
        if (!md5) return [];
        const fUrl = this.getResUrl(c.res) || url;
        const origin = `https://${this.getHost(fUrl)}`;
        const p = await this.safeGet(client, origin + md5[0], { "User-Agent": this.ua, "Referer": fUrl });
        if (!p.ok || p.res.statusCode !== 200 || !p.res.body.startsWith("http")) return [];
        const vu = `${p.res.body.trim()}a1B2c3D4e5?token=${md5[0].split("/").pop()}&expiry=${Date.now()}`;
        return [{ url: vu, quality: label, originalUrl: vu, headers: { "User-Agent": this.ua, "Referer": `${origin}/` } }];
    }

    async extractStreamtape(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        return (c.ok && c.res.statusCode === 200) ? this.parseStreamtape(c.res.body, label) : [];
    }

    parseStreamtape(html, label) {
        const m = html.match(/robotlink['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(['"]([^'"]+)['"]\)\.substring\((\d+)\)/);
        if (!m) return [];
        let vu = m[1] + m[2].substring(parseInt(m[3], 10));
        if (vu.startsWith("//")) vu = "https:" + vu;
        if (!vu.startsWith("http")) vu = "https://" + vu.replace(/^\/+/, "");
        return [{ url: vu, quality: label, originalUrl: vu, headers: { "User-Agent": this.ua, "Referer": "https://streamtape.com/" } }];
    }

    getFilterList() {
        return [{
            type_name: "SelectFilter",
            name: "القسم",
            type: "listing",
            state: 0,
            values: [
                { type_name: "SelectOption", name: "قائمة الأنمي", value: "browse" },
                { type_name: "SelectOption", name: "الأفلام", value: "movies" }
            ]
        }];
    }

    getSourcePreferences() {
        return [
            {
                key: "pref_quality",
                listPreference: {
                    title: "Preferred Quality",
                    summary: "Choose target video resolution (under 720p is hidden)",
                    valueIndex: 1,
                    entries: ["4K", "FHD (1080p)", "HD (720p)", "Auto"],
                    entryValues: ["4K", "FHD", "HD", "Auto"]
                }
            },
            {
                key: "pref_server",
                listPreference: {
                    title: "Preferred Server",
                    summary: "Prioritize a specific server at the top of the list",
                    valueIndex: 0,
                    entries: ["Any Server", "Videa", "Mp4Upload", "Ok.ru", "Dailymotion", "Yonaplay", "Dood", "Streamtape", "Hgcloud"],
                    entryValues: ["Any Server", "Videa", "Mp4Upload", "Ok.ru", "Dailymotion", "Yonaplay", "Dood", "Streamtape", "Hgcloud"]
                }
            },
            {
                key: "pref_skip_hgcloud",
                switchPreferenceCompat: {
                    title: "Skip Hgcloud (Faster Loading)",
                    summary: "Skip hgcloud.to unlocks on iOS where AnymeX hides redirects. Turn off if a future app update fixes redirects.",
                    value: true
                }
            },
            {
                key: "pref_debug",
                switchPreferenceCompat: {
                    title: "Debug Mode",
                    summary: "Append diagnostic rows at the bottom of the server list",
                    value: false
                }
            }
        ];
    }
}
// END OF WITANIME v0.0.41
