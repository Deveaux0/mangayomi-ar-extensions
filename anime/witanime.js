const mangayomiSources = [{
    "name": "WitAnime",
    "lang": "ar",
    "baseUrl": "https://witanime.site",
    "apiUrl": "",
    "iconUrl": "https://witanime.site/apple-touch-icon.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.26",
    "pkgPath": "",
    "notes": "Fix stream-gate redirect resolution, cookie fallback, Ok.ru/Streamtape extractors, and diagnostics",
    "preferences": [
        {
            "key": "pref_quality",
            "name": "Preferred Quality",
            "type": "List",
            "list": ["4K", "FHD", "HD", "SD", "Auto"],
            "value": "FHD"
        },
        {
            "key": "pref_server",
            "name": "Preferred Server",
            "type": "List",
            "list": ["Any Server", "Videa", "Yonaplay", "Hgcloud", "StreamWish", "Mp4Upload", "Ok.ru", "Dailymotion", "Mediafire", "Dood", "Streamtape"],
            "value": "Any Server"
        }
    ]
}];

class DefaultExtension extends MProvider {
    get baseUrl() {
        const raw = (this.source && this.source.baseUrl) ? this.source.baseUrl : "https://witanime.site";
        return raw.replace(/\/+$/, "");
    }

    get ua() {
        return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    }

    getHeaders(url) {
        return {
            "User-Agent": this.ua,
            "Referer": `${this.baseUrl}/`
        };
    }

    get supportsLatest() {
        return true;
    }

    ensureAbsoluteUrl(url) {
        if (!url) return "";
        const trimmed = String(url).trim();
        if (
            !trimmed ||
            trimmed === "null" ||
            trimmed === "undefined" ||
            trimmed === "#" ||
            trimmed.startsWith("javascript:")
        ) {
            return "";
        }
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return trimmed;
        }
        if (trimmed.startsWith("//")) {
            return "https:" + trimmed;
        }
        return this.baseUrl + (trimmed.startsWith("/") ? trimmed : "/" + trimmed);
    }

    getHost(url) {
        const m = String(url || "").match(/^https?:\/\/([^\/\?#]+)/i);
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

    getResponseUrl(res) {
        if (!res) return "";
        if (res.request && res.request.url) return String(res.request.url);
        if (res.url) return String(res.url);
        return "";
    }

    extractCookies(headers, cookieMap) {
        const raw = this.getHeader(headers, "set-cookie");
        if (!raw) return;
        const entries = Array.isArray(raw) ? raw : String(raw).split(/,(?=\s*[A-Za-z0-9_\-]+=)/);
        for (let i = 0; i < entries.length; i++) {
            const pair = String(entries[i]).split(";")[0].trim();
            const eq = pair.indexOf("=");
            if (eq > 0) {
                const key = pair.substring(0, eq).trim();
                const val = pair.substring(eq + 1).trim();
                cookieMap[key] = val;
            }
        }
    }

    buildCookieHeader(cookieMap) {
        const parts = [];
        for (const key in cookieMap) {
            if (Object.prototype.hasOwnProperty.call(cookieMap, key)) {
                parts.push(`${key}=${cookieMap[key]}`);
            }
        }
        return parts.join("; ");
    }

    base64Decode(str) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const raw = String(str || "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
        let decoded = "";
        let buffer = 0;
        let bits = 0;
        for (let i = 0; i < raw.length; i++) {
            const val = chars.indexOf(raw[i]);
            if (val === -1) continue;
            buffer = (buffer << 6) | val;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                decoded += String.fromCharCode((buffer >> bits) & 0xff);
            }
        }
        return decoded;
    }

    base64ToBytes(str) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        const raw = String(str || "").replace(/=+$/, "");
        const bytes = [];
        let buffer = 0;
        let bits = 0;
        for (let i = 0; i < raw.length; i++) {
            const val = chars.indexOf(raw[i]);
            if (val === -1) continue;
            buffer = (buffer << 6) | val;
            bits += 6;
            if (bits >= 8) {
                bits -= 8;
                bytes.push((buffer >> bits) & 0xff);
            }
        }
        return bytes;
    }

    parseCards(doc) {
        const cards = doc.select("div[data-preview-card] > a[href]");
        const list = [];
        for (const card of cards) {
            const titleEl = card.selectFirst("h3");
            const imgEl = card.selectFirst("img");
            const rawLink = card.getHref || card.attr("href") || "";
            const link = this.ensureAbsoluteUrl(rawLink);
            const name = titleEl ? titleEl.text.trim() : "";
            const imageUrl = imgEl ? this.ensureAbsoluteUrl(imgEl.getSrc || imgEl.attr("src") || "") : "";
            if (name && link) {
                list.push({ name, link, imageUrl });
            }
        }
        return list;
    }

    hasNextBrowsePage(doc, html) {
        if (doc.selectFirst('a[rel="next"]') !== null) return true;
        return /wire:click=["']nextPage["'](?![^>]*disabled)/i.test(html || "");
    }

    // ============================== Popular / Browse ===============================
    async getPopular(page) {
        return await this.browse(page, []);
    }

    async browse(page, filters) {
        let listing = "browse";
        const queryParts = [];

        if (filters && filters.length > 0) {
            for (const filter of filters) {
                if (!filter || filter.state <= 0 || !filter.values || !filter.values[filter.state]) continue;
                const val = filter.values[filter.state].value;
                if (!val) continue;
                if (filter.type === "listing" && val === "movies") {
                    listing = "movies";
                } else if (filter.type && filter.type !== "listing") {
                    queryParts.push(`${encodeURIComponent(filter.type)}=${encodeURIComponent(val)}`);
                }
            }
        }

        let url = `${this.baseUrl}/${listing}/page/${page}`;
        if (queryParts.length > 0) {
            url += "?" + queryParts.join("&");
        }

        const client = new Client();
        const res = await client.get(url, this.getHeaders(url));
        if (res.statusCode !== 200) {
            throw new Error(`Browse HTTP ${res.statusCode} at ${url}`);
        }

        const doc = new Document(res.body);
        return {
            list: this.parseCards(doc),
            hasNextPage: this.hasNextBrowsePage(doc, res.body)
        };
    }

    // =============================== Latest ===============================
    async getLatestUpdates(page) {
        const client = new Client();
        const url = `${this.baseUrl}/new-episodes?page=${page}`;
        const res = await client.get(url, {
            "User-Agent": this.ua,
            "Referer": `${this.baseUrl}/`,
            "Accept": "application/json"
        });
        if (res.statusCode !== 200) {
            throw new Error(`Latest HTTP ${res.statusCode} at ${url}`);
        }

        const data = JSON.parse(res.body);
        const doc = new Document(data.html || "");
        const elements = doc.select('a[href*="/watch/"]');
        const list = [];
        const seen = {};

        for (const el of elements) {
            const rawHref = el.getHref || el.attr("href") || "";
            const absHref = this.ensureAbsoluteUrl(rawHref);
            const pathMatch = absHref.match(/\/watch\/([^\/\?#]+)(?:\/([^\/\?#]+))?/);
            if (!pathMatch) continue;

            const link = pathMatch[1] === "movie" && pathMatch[2]
                ? `${this.baseUrl}/movie/${pathMatch[2]}`
                : `${this.baseUrl}/anime/${pathMatch[1]}`;

            if (seen[link]) continue;
            seen[link] = true;

            const titleEl = el.selectFirst("h3");
            const imgEl = el.selectFirst("img");
            const name = titleEl ? titleEl.text.trim() : "";
            const imageUrl = imgEl ? this.ensureAbsoluteUrl(imgEl.getSrc || imgEl.attr("src") || "") : "";
            if (name && link) {
                list.push({ name, link, imageUrl });
            }
        }

        return {
            list,
            hasNextPage: Boolean(data.hasOlder)
        };
    }

    // =============================== Search ===============================
    async search(query, page, filters) {
        const q = String(query || "").trim();
        if (!q) {
            return await this.browse(page, filters);
        }

        const client = new Client();
        const url = `${this.baseUrl}/search?q=${encodeURIComponent(q)}`;
        const res = await client.get(url, this.getHeaders(url));
        if (res.statusCode !== 200) {
            throw new Error(`Search HTTP ${res.statusCode} at ${url}`);
        }

        const doc = new Document(res.body);
        return {
            list: this.parseCards(doc),
            hasNextPage: false
        };
    }

    // =========================== Anime Details & Episodes ============================
    async getDetail(url) {
        const targetUrl = this.ensureAbsoluteUrl(url);
        if (!targetUrl) {
            throw new Error(`Invalid detail URL: "${url}"`);
        }

        const client = new Client();
        const res = await client.get(targetUrl, this.getHeaders(targetUrl));
        if (res.statusCode !== 200) {
            throw new Error(`Detail HTTP ${res.statusCode} at ${targetUrl}`);
        }

        const html = res.body;
        const doc = new Document(html);
        const isMovie = targetUrl.includes("/movie/");

        const titleEl = doc.selectFirst("h1");
        let name = titleEl ? titleEl.text.trim() : "";

        const posterEl = doc.selectFirst('img[src*="/posters/"]');
        const ogImgEl = doc.selectFirst('meta[property="og:image"]');
        let imageUrl = posterEl
            ? this.ensureAbsoluteUrl(posterEl.getSrc || posterEl.attr("src") || "")
            : (ogImgEl ? this.ensureAbsoluteUrl(ogImgEl.attr("content") || "") : "");

        const descEl = doc.selectFirst("p.leading-relaxed");
        let description = descEl ? descEl.text.trim() : "";

        const genres = [];
        const genreEls = doc.select("span.rounded-full");
        for (const el of genreEls) {
            const g = el.text.trim();
            if (g && !/\d+\s*حلقة/.test(g) && genres.indexOf(g) === -1) {
                genres.push(g);
            }
        }

        const ldMatches = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];
        for (const block of ldMatches) {
            const inner = block.replace(/<script[^>]*>/i, "").replace(/<\/script>/i, "").trim();
            try {
                const ld = JSON.parse(inner);
                if (ld["@type"] === "TVSeries" || ld["@type"] === "Movie") {
                    if (!name && ld.name) name = ld.name;
                    if (!description && ld.description) description = ld.description;
                    if (!imageUrl && ld.image) imageUrl = this.ensureAbsoluteUrl(ld.image);
                    if (genres.length === 0 && Array.isArray(ld.genre)) {
                        for (const g of ld.genre) genres.push(String(g));
                    }
                }
            } catch (e) {}
        }

        let status = 5;
        if (isMovie) {
            status = 1;
        } else {
            const statusBadges = doc.select("span.bg-neutral-800");
            for (const badge of statusBadges) {
                const text = badge.text.trim();
                if (text.includes("مستمر") || text.includes("يعرض")) {
                    status = 0;
                    break;
                }
                if (text.includes("مكتمل")) {
                    status = 1;
                    break;
                }
            }
        }

        const chapters = [];
        const episodeListEl = doc.selectFirst("div[data-episode-list]");
        if (episodeListEl) {
            const epLinks = episodeListEl.select('a[href*="/watch/"]');
            const seenEp = {};
            for (const el of epLinks) {
                const epUrl = this.ensureAbsoluteUrl(el.getHref || el.attr("href") || "");
                if (!epUrl || seenEp[epUrl]) continue;
                seenEp[epUrl] = true;

                const numMatch = epUrl.match(/\/([^\/\?#]+)$/);
                const num = numMatch ? numMatch[1] : "";
                const isFiller = el.text.includes("فيلر");
                chapters.push({
                    name: isFiller ? `الحلقة ${num} (فيلر)` : `الحلقة ${num}`,
                    url: epUrl
                });
            }
        }

        if (chapters.length === 0) {
            const movieEl = doc.selectFirst('a[href*="/watch/movie/"]');
            if (movieEl) {
                const movieUrl = this.ensureAbsoluteUrl(movieEl.getHref || movieEl.attr("href") || "");
                if (movieUrl) {
                    chapters.push({ name: "فيلم", url: movieUrl });
                }
            }
        }

        chapters.reverse();

        return {
            name,
            link: targetUrl,
            imageUrl,
            description,
            genre: genres,
            status,
            chapters
        };
    }

    // ============================ Video Links =============================
    async getVideoList(url) {
        const watchUrl = this.ensureAbsoluteUrl(url);
        if (!watchUrl) {
            throw new Error(`Invalid episode URL: "${url}"`);
        }

        const client = new Client();
        let noRedirectClient = client;
        try {
            noRedirectClient = new Client({ "followRedirects": false });
        } catch (e) {
            noRedirectClient = client;
        }

        const cookieMap = {};
        const diag = [];

        const watchRes = await client.get(watchUrl, this.getHeaders(watchUrl));
        if (watchRes.statusCode !== 200) {
            throw new Error(`Episode page HTTP ${watchRes.statusCode} at ${watchUrl}`);
        }
        this.extractCookies(watchRes.headers, cookieMap);

        const html = watchRes.body;
        const doc = new Document(html);
        const csrfEl = doc.selectFirst('meta[name="csrf-token"]');
        const csrfToken = csrfEl ? csrfEl.attr("content") : "";
        if (!csrfToken) {
            throw new Error("Missing CSRF token on episode page");
        }

        const sourcesMatch = html.match(/sourcesUrl:\s*'([^']+)'/);
        const fallbackPath = watchUrl.replace(this.baseUrl, "").replace(/\/+$/, "") + "/sources";
        const sourcesPath = sourcesMatch ? sourcesMatch[1].replace(/\\\//g, "/") : fallbackPath;
        const sourcesUrl = this.ensureAbsoluteUrl(sourcesPath);

        const makeAjaxHeaders = (withManualCookie) => {
            const hdrs = {
                "User-Agent": this.ua,
                "Accept": "application/json",
                "Referer": watchUrl,
                "Origin": this.baseUrl,
                "X-CSRF-TOKEN": csrfToken,
                "X-Requested-With": "XMLHttpRequest"
            };
            if (withManualCookie) {
                const ck = this.buildCookieHeader(cookieMap);
                if (ck) hdrs["Cookie"] = ck;
                if (cookieMap["XSRF-TOKEN"]) {
                    try {
                        hdrs["X-XSRF-TOKEN"] = decodeURIComponent(cookieMap["XSRF-TOKEN"]);
                    } catch (e) {}
                }
            }
            return hdrs;
        };

        // Try native cookie jar first so we do not overwrite cf_clearance
        let useManualCookie = false;
        let sourcesRes = await client.post(sourcesUrl, makeAjaxHeaders(false), {});
        if (sourcesRes.statusCode === 419 || sourcesRes.statusCode === 403 || sourcesRes.statusCode === 400) {
            useManualCookie = true;
            sourcesRes = await client.post(sourcesUrl, makeAjaxHeaders(true), {});
        }
        if (sourcesRes.statusCode !== 200) {
            // One final attempt with empty string body in case runtime rejects object body
            sourcesRes = await client.post(sourcesUrl, makeAjaxHeaders(useManualCookie), "");
        }
        if (sourcesRes.statusCode !== 200) {
            throw new Error(`Sources API HTTP ${sourcesRes.statusCode} at ${sourcesUrl}`);
        }
        this.extractCookies(sourcesRes.headers, cookieMap);

        let sourcesData;
        try {
            sourcesData = JSON.parse(sourcesRes.body);
        } catch (e) {
            throw new Error(`Sources API non-JSON: ${String(sourcesRes.body || "").substring(0, 100)}`);
        }
        if (sourcesData && sourcesData.data && !sourcesData.streams && !sourcesData.files) {
            sourcesData = sourcesData.data;
        }

        let preferredQuality = "FHD";
        let preferredServer = "Any Server";
        try {
            const preferences = new SharedPreferences();
            preferredQuality = preferences.get("pref_quality") || "FHD";
            preferredServer = preferences.get("pref_server") || "Any Server";
        } catch (e) {}

        const qualityRankMap = { "4K": 2160, "FHD": 1080, "HD": 720, "SD": 480 };
        const tokenRegex = /^[a-f0-9]{64}$/;
        const candidates = [];

        const collectGroup = (groupObj, isDownload) => {
            if (!groupObj || typeof groupObj !== "object") return;
            for (const quality in groupObj) {
                if (!Object.prototype.hasOwnProperty.call(groupObj, quality)) continue;
                const list = groupObj[quality];
                if (!Array.isArray(list)) continue;
                for (const src of list) {
                    if (!src || !src.token || !tokenRegex.test(src.token)) continue;
                    const rawLabel = String(src.label || "Server");
                    const capLabel = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
                    let display = (isDownload ? "تحميل: " : "") + capLabel;
                    if (src.version === "dub") display += " (مدبلج)";
                    if (src.lang && src.lang !== "jp") display += ` [${String(src.lang).toUpperCase()}]`;

                    let priority = qualityRankMap[quality] || 0;
                    if (preferredQuality !== "Auto" && quality.toUpperCase() === preferredQuality.toUpperCase()) {
                        priority += 10000;
                    }
                    if (preferredServer !== "Any Server" && display.toLowerCase().includes(preferredServer.toLowerCase())) {
                        priority += 5000;
                    }
                    if (!isDownload) priority += 1000;

                    candidates.push({
                        token: src.token,
                        download: isDownload,
                        quality,
                        label: `${display} - ${quality}`,
                        priority
                    });
                }
            }
        };

        collectGroup(sourcesData.streams, false);
        collectGroup(sourcesData.files, true);
        diag.push(`cands=${candidates.length}`);

        if (candidates.length === 0) {
            throw new Error(`No stream tokens in /sources response (keys: ${Object.keys(sourcesData || {}).join(",")})`);
        }

        // Cap to top 5 candidates to stay fast and avoid witanime.site rate limits
        candidates.sort((a, b) => b.priority - a.priority);
        const selected = candidates.slice(0, 5);

        const resolvedTargets = [];
        for (const item of selected) {
            try {
                const kind = item.download ? "download" : "stream";
                const unlockUrl = `${this.baseUrl}/watch/${kind}-source/${item.token}`;
                let unlockRes = await client.post(unlockUrl, makeAjaxHeaders(useManualCookie), {});
                if (unlockRes.statusCode !== 200 && unlockRes.statusCode !== 204) {
                    unlockRes = await client.post(unlockUrl, makeAjaxHeaders(!useManualCookie), "");
                }
                this.extractCookies(unlockRes.headers, cookieMap);

                const gateUrl = `${this.baseUrl}/watch/${kind}-gate/${item.token}`;
                // Gate refuses requests that carry a Referer header
                const gateHeaders = {
                    "User-Agent": this.ua,
                    "Sec-Fetch-Dest": item.download ? "document" : "iframe",
                    "Sec-Fetch-Mode": "navigate",
                    "Sec-Fetch-Site": "same-origin"
                };
                if (useManualCookie) {
                    const ck = this.buildCookieHeader(cookieMap);
                    if (ck) gateHeaders["Cookie"] = ck;
                }

                const gateRes = await noRedirectClient.get(gateUrl, gateHeaders);
                const locHeader = this.getHeader(gateRes.headers, "location");
                const finalRespUrl = this.getResponseUrl(gateRes);

                let hosterUrl = locHeader ? this.ensureAbsoluteUrl(locHeader) : "";
                if (!hosterUrl && finalRespUrl && !finalRespUrl.includes("/watch/")) {
                    hosterUrl = this.ensureAbsoluteUrl(finalRespUrl);
                }

                // If gate returned an intermediate HTML wrapper with iframe/video
                if (!hosterUrl && gateRes.body) {
                    const gateDoc = new Document(gateRes.body);
                    const el = gateDoc.selectFirst("iframe[src], video[src], source[src]");
                    if (el) {
                        hosterUrl = this.ensureAbsoluteUrl(el.attr("src") || el.getSrc || "");
                    }
                }

                if (diag.length < 4) {
                    diag.push(`${item.label}:u=${unlockRes.statusCode},g=${gateRes.statusCode},h=${hosterUrl ? this.getHost(hosterUrl) : "none"}`);
                }

                resolvedTargets.push({
                    hosterUrl,
                    gateBody: gateRes.body || "",
                    gateFinalUrl: finalRespUrl || hosterUrl || gateUrl,
                    title: item.label
                });
            } catch (e) {
                diag.push(`err(${item.label}):${e}`);
            }
        }

        const runWithTimeout = (promise, ms) => {
            if (typeof setTimeout !== "function") return promise;
            const timeoutGuard = new Promise((resolve) => {
                setTimeout(() => resolve([]), ms);
            });
            return Promise.race([promise, timeoutGuard]);
        };

        const extractPromises = resolvedTargets.map((target) => {
            const task = (async () => {
                let found = [];
                if (target.hosterUrl && !target.hosterUrl.includes("/watch/")) {
                    found = await this.extractFromHoster(target.hosterUrl, target.title);
                }
                // Fallback: if Client auto-followed redirect into the hoster page, parse gateBody directly
                if ((!found || found.length === 0) && target.gateBody) {
                    found = await this.extractFromHtmlBody(target.gateBody, target.gateFinalUrl, target.title);
                }
                return found || [];
            })();
            return runWithTimeout(task, 12000);
        });

        const nestedResults = await Promise.all(extractPromises);
        const videos = [];
        const seenUrl = {};
        for (const group of nestedResults) {
            if (!Array.isArray(group)) continue;
            for (const v of group) {
                if (!v || !v.url || seenUrl[v.url]) continue;
                seenUrl[v.url] = true;
                videos.push(v);
            }
        }

        if (videos.length === 0) {
            throw new Error(`0 streams extracted | ${diag.join(" ; ")}`);
        }

        const getQualityRank = (qStr) => {
            const q = String(qStr || "").toLowerCase();
            if (q.includes("2160") || q.includes("4k")) return 2160;
            if (q.includes("1080") || q.includes("fhd")) return 1080;
            if (q.includes("720") || q.includes("hd")) return 720;
            if (q.includes("480") || q.includes("sd")) return 480;
            if (q.includes("360")) return 360;
            return 0;
        };

        const scoreVideo = (video) => {
            let score = getQualityRank(video.quality);
            const qLow = String(video.quality || "").toLowerCase();
            const prefQ = preferredQuality.toLowerCase();
            const prefS = preferredServer.toLowerCase();
            if (prefQ !== "auto" && qLow.includes(prefQ)) score += 10000;
            if (prefS !== "any server" && prefS !== "any" && qLow.includes(prefS)) score += 5000;
            return score;
        };

        videos.sort((a, b) => scoreVideo(b) - scoreVideo(a));
        return videos;
    }

    // ============================ Hoster Extractors =============================
    async extractFromHoster(url, prefix) {
        const host = this.getHost(url);
        const wishDomains = [
            "streamwish", "hgcloud.to", "hgplaycdn.com", "hglamioz.com",
            "niramirus.com", "playnixes.com", "medixiru.com", "hanerix.com",
            "audinifer.com", "vibuxer.com", "masukestin.com", "lulustream", "lulu"
        ];

        try {
            if (host.includes("yonaplay")) {
                return await this.customYonaplayExtractor(url, prefix);
            }
            for (const d of wishDomains) {
                if (host.includes(d) || url.includes(d)) {
                    const normUrl = url
                        .replace("hgcloud.to", "hgplaycdn.com")
                        .replace("streamwish.to", "hgplaycdn.com")
                        .replace("streamwish.com", "hgplaycdn.com")
                        .replace("lulustream.com", "hgplaycdn.com");
                    return await this.customStreamWishExtractor(normUrl, prefix);
                }
            }
            if (host.includes("mp4upload")) {
                return await this.customMp4UploadExtractor(url, prefix);
            }
            if (host.includes("videa.hu") || host.includes("videakid.hu")) {
                return await this.customVideaExtractor(url, prefix);
            }
            if (host.includes("dailymotion") || host.includes("dai.ly")) {
                return await this.customDailymotionExtractor(url, prefix);
            }
            if (host.includes("ok.ru") || host.includes("odnoklassniki")) {
                return await this.customOkruExtractor(url, prefix);
            }
            if (host.includes("streamtape") || host.includes("strtape")) {
                return await this.customStreamtapeExtractor(url, prefix);
            }
            if (host.includes("4shared")) {
                return await this.customFourSharedExtractor(url, prefix);
            }
            if (host.includes("mediafire")) {
                return await this.customMediafireExtractor(url, prefix);
            }
            if (/dood|ds2play|d000d/i.test(host)) {
                return await this.customDoodExtractor(url, prefix);
            }
            if (host.includes("videas.fr")) {
                return await this.customVideasExtractor(url, prefix);
            }
            if (host.includes("dotplay.net")) {
                return await this.customDotPlayExtractor(url, prefix);
            }
            if (url.includes(".m3u8") || url.includes(".mp4")) {
                return [{
                    url,
                    quality: prefix,
                    originalUrl: url,
                    headers: this.getHeaders(url)
                }];
            }

            // Generic fallback for rotated hoster domains (fetch and inspect HTML body)
            const client = new Client();
            const res = await client.get(url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
            if (res.statusCode === 200 && res.body) {
                return await this.extractFromHtmlBody(res.body, this.getResponseUrl(res) || url, prefix);
            }
        } catch (e) {
            console.log(`Extractor error (${prefix}): ${e}`);
        }
        return [];
    }

    // Parses an already-fetched hoster HTML body when redirects were auto-followed
    async extractFromHtmlBody(html, pageUrl, prefix) {
        if (!html || typeof html !== "string") return [];

        if (html.includes("go_to_player(")) {
            return await this.parseYonaplayHtml(html, prefix);
        }
        if (html.includes('id="downloadButton"') && html.includes("mediafire")) {
            return this.parseMediafireHtml(html, prefix);
        }
        if (html.includes("_xt") && html.includes("videa")) {
            const vidMatch = (pageUrl + " " + html).match(/(?:\?v=|player\/v\/|videok\/[^\-]+\-)([A-Za-z0-9_-]{8,})/);
            if (vidMatch) {
                return await this.parseVideaHtml(html, vidMatch[1], prefix);
            }
        }
        if (html.includes("player.src(") || html.includes("mp4upload")) {
            const mp4 = this.parseMp4UploadHtml(html, prefix);
            if (mp4.length > 0) return mp4;
        }
        if (html.includes("eval(function(p,a,c,k,e,d)")) {
            const sw = await this.parseStreamWishHtml(html, pageUrl, prefix);
            if (sw.length > 0) return sw;
        }
        if (html.includes("data-options") && (html.includes("ok.ru") || html.includes("ondemandHls") || html.includes("hlsManifestUrl"))) {
            const ok = this.parseOkruHtml(html, prefix);
            if (ok.length > 0) return ok;
        }
        if (html.includes("robotlink")) {
            const st = this.parseStreamtapeHtml(html, prefix);
            if (st.length > 0) return st;
        }
        if (html.includes('id="data-embed"')) {
            const vd = this.parseVideasHtml(html, prefix);
            if (vd.length > 0) return vd;
        }

        // Direct m3u8 / mp4 URL fallback inside HTML/scripts
        const directMatch = html.replace(/\\\//g, "/").match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i);
        if (directMatch && !/\.vtt|\.srt|trailer|promo|ads/i.test(directMatch[0])) {
            return [{
                url: directMatch[0],
                quality: prefix,
                originalUrl: directMatch[0],
                headers: { "User-Agent": this.ua, "Referer": pageUrl || `${this.baseUrl}/` }
            }];
        }

        return [];
    }

    async customYonaplayExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, {
            "User-Agent": this.ua,
            "Referer": `${this.baseUrl}/`
        });
        if (res.statusCode !== 200) return [];
        return await this.parseYonaplayHtml(res.body, prefix);
    }

    async parseYonaplayHtml(html, prefix) {
        const matches = html.match(/go_to_player\('([^']+)'\)/g) || [];
        for (const m of matches) {
            const raw = m.match(/go_to_player\('([^']+)'\)/)[1];
            let subUrl = raw;
            if (!raw.startsWith("http") && !raw.startsWith("//")) {
                const decoded = this.base64Decode(raw);
                if (decoded.startsWith("http") || decoded.startsWith("//")) {
                    subUrl = decoded;
                }
            }
            if (subUrl.startsWith("//")) subUrl = "https:" + subUrl;
            if (!subUrl.startsWith("http")) continue;

            const subVideos = await this.extractFromHoster(subUrl, `${prefix} (Yona)`);
            if (subVideos && subVideos.length > 0) {
                return subVideos;
            }
        }
        return [];
    }

    async customMediafireExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, { "User-Agent": this.ua });
        if (res.statusCode !== 200) return [];
        return this.parseMediafireHtml(res.body, prefix);
    }

    parseMediafireHtml(html, prefix) {
        const doc = new Document(html);
        const btn = doc.selectFirst("a#downloadButton");
        const videoUrl = btn ? (btn.getHref || btn.attr("href") || "") : "";
        if (!videoUrl) return [];
        return [{
            url: videoUrl,
            quality: prefix,
            originalUrl: videoUrl,
            headers: { "User-Agent": this.ua }
        }];
    }

    async customOkruExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, {
            "User-Agent": this.ua,
            "Referer": "https://ok.ru/"
        });
        if (res.statusCode !== 200) return [];
        return this.parseOkruHtml(res.body, prefix);
    }

    parseOkruHtml(html, prefix) {
        const unescaped = html
            .replace(/&quot;/g, '"')
            .replace(/\\u0026/g, "&")
            .replace(/\\\//g, "/")
            .replace(/\\"/g, '"');

        const videos = [];
        const hlsMatch = unescaped.match(/"(?:hlsManifestUrl|ondemandHls)"\s*:\s*"(https?:\/\/[^"]+)"/);
        if (hlsMatch) {
            videos.push({
                url: hlsMatch[1],
                quality: `${prefix} (HLS)`,
                originalUrl: hlsMatch[1],
                headers: { "User-Agent": this.ua, "Referer": "https://ok.ru/" }
            });
        }

        const vidRegex = /"name"\s*:\s*"(full|hd|sd|low|lowest|mobile)"\s*,\s*"url"\s*:\s*"(https?:\/\/[^"]+)"/g;
        const nameMap = { full: "1080p", hd: "720p", sd: "480p", low: "360p", lowest: "240p", mobile: "144p" };
        let m;
        while ((m = vidRegex.exec(unescaped)) !== null) {
            const qLabel = nameMap[m[1]] || m[1];
            videos.push({
                url: m[2],
                quality: `${prefix} (${qLabel})`,
                originalUrl: m[2],
                headers: { "User-Agent": this.ua, "Referer": "https://ok.ru/" }
            });
        }
        return videos;
    }

    async customStreamtapeExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (res.statusCode !== 200) return [];
        return this.parseStreamtapeHtml(res.body, prefix);
    }

    parseStreamtapeHtml(html, prefix) {
        const m = html.match(/robotlink['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(['"]([^'"]+)['"]\)\.substring\((\d+)\)/);
        if (!m) return [];
        const part1 = m[1];
        const part2 = m[2].substring(parseInt(m[3], 10));
        let videoUrl = part1 + part2;
        if (videoUrl.startsWith("//")) videoUrl = "https:" + videoUrl;
        if (!videoUrl.startsWith("http")) videoUrl = "https://" + videoUrl.replace(/^\/+/, "");
        return [{
            url: videoUrl,
            quality: prefix,
            originalUrl: videoUrl,
            headers: { "User-Agent": this.ua, "Referer": "https://streamtape.com/" }
        }];
    }

    async customDoodExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, {
            "User-Agent": this.ua,
            "Referer": `${this.baseUrl}/`
        });
        if (res.statusCode !== 200) return [];

        const md5Match = res.body.match(/\/pass_md5\/[^'"\s]+/);
        if (!md5Match) return [];
        const finalUrl = this.getResponseUrl(res) || url;
        const host = this.getHost(finalUrl);
        const origin = `https://${host}`;
        const passRes = await client.get(origin + md5Match[0], {
            "User-Agent": this.ua,
            "Referer": finalUrl
        });
        if (passRes.statusCode !== 200 || !passRes.body.startsWith("http")) return [];

        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        let rnd = "";
        for (let i = 0; i < 10; i++) rnd += chars.charAt(Math.floor(Math.random() * chars.length));
        const token = md5Match[0].split("/").pop();
        const videoUrl = `${passRes.body.trim()}${rnd}?token=${token}&expiry=${Date.now()}`;

        return [{
            url: videoUrl,
            quality: prefix,
            originalUrl: videoUrl,
            headers: { "User-Agent": this.ua, "Referer": `${origin}/` }
        }];
    }

    async customStreamWishExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, {
            "User-Agent": this.ua,
            "Referer": `${this.baseUrl}/`
        });
        if (res.statusCode !== 200) return [];
        return await this.parseStreamWishHtml(res.body, this.getResponseUrl(res) || url, prefix);
    }

    async parseStreamWishHtml(html, pageUrl, prefix) {
        const match = html.match(/eval\(function\(p,a,c,k,e,d\).*?return p\}\('(.*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(.*?)'\.split\('\|'\)/s);
        if (!match) return [];

        let p = match[1];
        const a = parseInt(match[2], 10);
        const c = parseInt(match[3], 10);
        const k = match[4].split("|");

        function baseN(num, b) {
            const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
            return num < b ? chars[num] : baseN(Math.floor(num / b), b) + chars[num % b];
        }

        for (let i = c - 1; i >= 0; i--) {
            if (k[i]) {
                const regex = new RegExp("\\b" + baseN(i, a) + "\\b", "g");
                p = p.replace(regex, () => k[i]);
            }
        }

        const linksStart = p.indexOf("var links=");
        let linksObj = null;
        if (linksStart !== -1) {
            const braceStart = p.indexOf("{", linksStart);
            let depth = 0;
            let braceEnd = -1;
            for (let i = braceStart; i < p.length; i++) {
                if (p[i] === "{") depth++;
                else if (p[i] === "}") {
                    depth--;
                    if (depth === 0) { braceEnd = i; break; }
                }
            }
            if (braceEnd !== -1) {
                try {
                    linksObj = JSON.parse(p.substring(braceStart, braceEnd + 1));
                } catch (e) {}
            }
        }

        let masterUrl = linksObj ? (linksObj.hls2 || linksObj.hls3 || linksObj.hls4) : "";
        if (!masterUrl) {
            const fileMatch = p.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/);
            if (fileMatch) masterUrl = fileMatch[1];
        }
        if (!masterUrl) return [];

        const playerHost = this.getHost(pageUrl) || "hgplaycdn.com";
        if (masterUrl.startsWith("/")) {
            masterUrl = "https://" + playerHost + masterUrl;
        }

        const client = new Client();
        const playlistRes = await client.get(masterUrl, {
            "User-Agent": this.ua,
            "Accept": "*/*",
            "Origin": "https://" + playerHost,
            "Referer": "https://" + playerHost + "/"
        });
        if (playlistRes.statusCode !== 200) {
            return [{
                url: masterUrl,
                quality: `${prefix} (Auto)`,
                originalUrl: masterUrl,
                headers: { "User-Agent": this.ua, "Referer": "https://" + playerHost + "/" }
            }];
        }

        const masterPlaylist = playlistRes.body;
        const qIdx = masterUrl.indexOf("?");
        const cleanUrl = qIdx !== -1 ? masterUrl.substring(0, qIdx) : masterUrl;
        const masterBase = cleanUrl.substring(0, cleanUrl.lastIndexOf("/")) + "/";
        const parts = masterPlaylist.split("#EXT-X-STREAM-INF:");
        const videos = [];

        for (let i = 1; i < parts.length; i++) {
            const part = parts[i];
            const resMatch = part.match(/RESOLUTION=\d+x(\d+)/);
            const resolution = resMatch ? resMatch[1] + "p" : "Video";
            const nl = part.indexOf("\n");
            if (nl === -1) continue;
            const after = part.substring(nl + 1).trim();
            const nl2 = after.indexOf("\n");
            const subPath = nl2 !== -1 ? after.substring(0, nl2).trim() : after;
            if (!subPath) continue;

            const videoUrl = subPath.startsWith("http") ? subPath : (masterBase + subPath);
            videos.push({
                url: videoUrl,
                quality: `${prefix} (${resolution})`,
                originalUrl: videoUrl,
                headers: { "User-Agent": this.ua }
            });
        }
        return videos.length > 0 ? videos : [{
            url: masterUrl,
            quality: `${prefix} (Auto)`,
            originalUrl: masterUrl,
            headers: { "User-Agent": this.ua }
        }];
    }

    async customVideaExtractor(url, prefix) {
        const client = new Client();
        const headers = { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` };
        const res = await client.get(url, headers);
        if (res.statusCode !== 200) return [];
        const videoIdMatch = url.match(/(?:\?v=|player\/v\/|videok\/[^\-]+\-)([^?#&]+)/);
        if (!videoIdMatch) return [];
        return await this.parseVideaHtml(res.body, videoIdMatch[1], prefix);
    }

    async parseVideaHtml(html, videoId, prefix) {
        const xtMatch = html.match(/_xt\s*=\s*"([^"]+)"/);
        if (!xtMatch) return [];

        const nonce = xtMatch[1];
        const l = nonce.substring(0, 32);
        const s = nonce.substring(32);
        const staticSecret = "xHb0ZvME5q8CBcoQi6AngerDu3FGO9fkUlwPmLVY_RTzj2hJIS4NasXWKy1td7p";
        let result = "";
        for (let i = 0; i < 32; i++) {
            const secretIdx = staticSecret.indexOf(l[i]);
            if (secretIdx === -1) continue;
            result += s[i - (secretIdx - 31)];
        }

        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let randomSeed = "";
        for (let i = 0; i < 8; i++) randomSeed += chars.charAt(Math.floor(Math.random() * chars.length));

        const client = new Client();
        const xmlUrl = `https://videa.hu/player/xml?v=${videoId}&_s=${randomSeed}&_t=${result.substring(0, 16)}`;
        const xmlRes = await client.get(xmlUrl, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (xmlRes.statusCode !== 200) return [];

        let xmlText = xmlRes.body;
        if (!xmlText.startsWith("<?xml")) {
            const xsHeader = this.getHeader(xmlRes.headers, "x-videa-xs") || "";
            const key = result.substring(16) + randomSeed + xsHeader;
            const cipherBytes = this.base64ToBytes(xmlText);
            const S = [];
            for (let i = 0; i < 256; i++) S[i] = i;
            let j = 0;
            for (let i = 0; i < 256; i++) {
                j = (j + S[i] + key.charCodeAt(i % key.length)) % 256;
                const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
            }
            let i = 0;
            j = 0;
            let decrypted = "";
            for (let m = 0; m < cipherBytes.length; m++) {
                i = (i + 1) % 256;
                j = (j + S[i]) % 256;
                const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
                decrypted += String.fromCharCode(S[(S[i] + S[j]) % 256] ^ cipherBytes[m]);
            }
            xmlText = decrypted;
        }

        const videos = [];
        const sourceMatches = xmlText.match(/<video_source[^>]*>([\s\S]*?)<\/video_source>/g) || [];
        for (const match of sourceMatches) {
            const urlMatch = match.match(/<video_source[^>]*>([\s\S]*?)<\/video_source>/);
            let videoUrl = urlMatch ? urlMatch[1].trim() : "";
            if (!videoUrl) continue;
            if (videoUrl.startsWith("//")) videoUrl = "https:" + videoUrl;

            const nameMatch = match.match(/name="([^"]+)"/);
            const expMatch = match.match(/exp="([^"]+)"/);
            const name = nameMatch ? nameMatch[1] : "Video";
            const exp = expMatch ? expMatch[1] : "";

            if (name && exp) {
                const hashMatch = xmlText.match(new RegExp(`<hash_value_${name}>([^<]+)<\\/hash_value_${name}>`));
                if (hashMatch) {
                    videoUrl += (videoUrl.includes("?") ? "&" : "?") + `md5=${hashMatch[1].trim()}&expires=${exp}`;
                }
            }

            videos.push({
                url: videoUrl,
                quality: `${prefix} (${name})`,
                originalUrl: videoUrl,
                headers: { "User-Agent": this.ua }
            });
        }
        return videos;
    }

    async customMp4UploadExtractor(url, prefix) {
        const client = new Client();
        const headers = { "User-Agent": this.ua, "Referer": "https://mp4upload.com/" };
        const res = await client.get(url, headers);
        if (res.statusCode !== 200 || res.body.includes("File was deleted") || res.body.includes("File Not Found")) {
            return [];
        }
        return this.parseMp4UploadHtml(res.body, prefix);
    }

    parseMp4UploadHtml(html, prefix) {
        const headers = { "User-Agent": this.ua, "Referer": "https://mp4upload.com/" };
        let script = "";
        const match = html.match(/eval\(function\(p,a,c,k,e,d\).*?return p\}\('(.*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(.*?)'\.split\('\|'\)/s);
        if (match) {
            let p = match[1];
            const a = parseInt(match[2], 10);
            const c = parseInt(match[3], 10);
            const k = match[4].split("|");
            function baseN(num, b) {
                const chars = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
                return num < b ? chars[num] : baseN(Math.floor(num / b), b) + chars[num % b];
            }
            for (let i = c - 1; i >= 0; i--) {
                if (k[i]) p = p.replace(new RegExp("\\b" + baseN(i, a) + "\\b", "g"), () => k[i]);
            }
            script = p;
        } else {
            const scriptRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
            let m;
            while ((m = scriptRegex.exec(html)) !== null) {
                if (m[1].includes("player.src(")) {
                    script = m[1];
                    break;
                }
            }
        }
        if (!script) return [];

        const srcMatch = script.match(/src\s*:\s*["']([^"']+)["']/);
        if (!srcMatch) return [];
        const resMatch = script.match(/\bHEIGHT=(\d+)/i);
        const resolution = resMatch ? resMatch[1] + "p" : "MP4";

        return [{
            url: srcMatch[1],
            quality: `${prefix} (${resolution})`,
            originalUrl: srcMatch[1],
            headers
        }];
    }

    async customDailymotionExtractor(url, prefix) {
        const client = new Client();
        let videoIdMatch = url.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
        if (!videoIdMatch) videoIdMatch = url.match(/(?:video|embed\/video)\/([a-zA-Z0-9]+)/);
        if (!videoIdMatch) return [];
        const videoId = videoIdMatch[1];

        const dmHeaders = { "User-Agent": this.ua, "Referer": "https://www.dailymotion.com/" };
        const normalizeUrl = (u) => u ? u.replace(/\\\//g, "/").replace(/\\\\/g, "") : null;

        try {
            const metaRes = await client.get(`https://www.dailymotion.com/player/metadata/video/${videoId}`, {
                "User-Agent": this.ua,
                "Accept": "application/json, text/plain, */*"
            });
            if (metaRes.statusCode === 200) {
                const metaData = JSON.parse(metaRes.body);
                const qualities = metaData && metaData.qualities;
                if (qualities && qualities.auto && qualities.auto.length > 0) {
                    const masterUrl = normalizeUrl(qualities.auto[0].url);
                    if (masterUrl) {
                        return [{
                            url: masterUrl,
                            quality: `${prefix} (Auto)`,
                            originalUrl: masterUrl,
                            headers: dmHeaders
                        }];
                    }
                }
            }
        } catch (e) {}
        return [];
    }

    async customFourSharedExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, { "User-Agent": this.ua, "Referer": "https://yonaplay.net/" });
        if (res.statusCode !== 200) return [];
        const doc = new Document(res.body);
        const sourceEl = doc.selectFirst("source");
        let videoUrl = sourceEl ? sourceEl.attr("src") : "";
        if (!videoUrl) {
            const m = res.body.match(/<source[^>]*src="([^"]+)"/i);
            if (m) videoUrl = m[1];
        }
        if (!videoUrl) return [];
        return [{
            url: videoUrl,
            quality: prefix,
            originalUrl: videoUrl,
            headers: { "User-Agent": this.ua }
        }];
    }

    async customVideasExtractor(url, prefix) {
        const client = new Client();
        const res = await client.get(url, { "User-Agent": this.ua });
        if (res.statusCode !== 200) return [];
        return this.parseVideasHtml(res.body, prefix);
    }

    parseVideasHtml(html, prefix) {
        const m = html.match(/<script[^>]*id="data-embed"[^>]*>([\s\S]*?)<\/script>/i);
        if (!m) return [];
        try {
            const data = JSON.parse(m[1]);
            const videos = [];
            if (Array.isArray(data.medias)) {
                for (const media of data.medias) {
                    if (media.src) {
                        videos.push({
                            url: media.src,
                            quality: prefix,
                            originalUrl: media.src,
                            headers: { "User-Agent": this.ua }
                        });
                    }
                }
            }
            return videos;
        } catch (e) {
            return [];
        }
    }

    async customDotPlayExtractor(url, prefix) {
        const codeMatch = url.match(/embed\/([a-zA-Z0-9]+)/);
        if (!codeMatch) return [];
        const code = codeMatch[1];
        const client = new Client();
        const res = await client.get(`https://dotplay.net/api.php?code=${code}`, {
            "User-Agent": this.ua,
            "Accept": "application/json",
            "Referer": `https://dotplay.net/embed/${code}`
        });
        if (res.statusCode !== 200) return [];
        try {
            const data = JSON.parse(res.body);
            if (data.success && data.video_url) {
                const videoUrl = this.base64Decode(data.video_url).split("|")[0];
                if (videoUrl) {
                    return [{
                        url: videoUrl,
                        quality: prefix,
                        originalUrl: videoUrl,
                        headers: { "User-Agent": this.ua }
                    }];
                }
            }
        } catch (e) {}
        return [];
    }

    getFilterList() {
        return [
            {
                type_name: "SelectFilter",
                name: "القسم",
                type: "listing",
                state: 0,
                values: [
                    { type_name: "SelectOption", name: "قائمة الأنمي", value: "browse" },
                    { type_name: "SelectOption", name: "الأفلام", value: "movies" }
                ]
            }
        ];
    }
}
