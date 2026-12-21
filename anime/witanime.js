const mangayomiSources = [{
    "name": "WitAnime",
    "lang": "ar",
    "baseUrl": "https://witanime.site",
    "apiUrl": "",
    "iconUrl": "https://witanime.site/apple-touch-icon.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.27",
    "pkgPath": "",
    "notes": "Safe HTTP wrappers, Dart HTTP fallback, and visible server-list diagnostics",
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

    async safeGet(client, url, headers) {
        try {
            const res = await client.get(url, headers);
            return { ok: true, res };
        } catch (e) {
            return { ok: false, error: String(e).substring(0, 120) };
        }
    }

    async safePost(client, url, headers, body) {
        try {
            const res = await client.post(url, headers, body);
            return { ok: true, res };
        } catch (e) {
            return { ok: false, error: String(e).substring(0, 120) };
        }
    }

    makeDiagVideo(label) {
        return {
            url: `${this.baseUrl}/debug.mp4`,
            quality: `[v27] ${label}`,
            originalUrl: `${this.baseUrl}/debug.mp4`,
            headers: { "User-Agent": this.ua }
        };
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
        const diag = [];
        try {
            const watchUrl = this.ensureAbsoluteUrl(url);
            if (!watchUrl) {
                return [this.makeDiagVideo(`Bad URL: ${url}`)];
            }

            // Try default client first, then Dart HTTP client if /sources fails
            const trySession = async (useDart) => {
                let activeClient;
                let noRedirectClient;
                try {
                    activeClient = useDart ? new Client({ "useDartHttpClient": true }) : new Client();
                } catch (e) {
                    return { ok: false, note: `ctor(${useDart ? "dart" : "rhttp"}):${String(e).substring(0, 60)}` };
                }
                try {
                    noRedirectClient = useDart
                        ? new Client({ "useDartHttpClient": true, "followRedirects": false })
                        : new Client({ "followRedirects": false });
                } catch (e) {
                    noRedirectClient = activeClient;
                }

                const cookieMap = {};
                const wCall = await this.safeGet(activeClient, watchUrl, this.getHeaders(watchUrl));
                if (!wCall.ok) {
                    return { ok: false, note: `watchErr(${useDart ? "dart" : "rhttp"}):${wCall.error}` };
                }
                if (wCall.res.statusCode !== 200) {
                    return { ok: false, note: `watchHTTP=${wCall.res.statusCode}(${useDart ? "dart" : "rhttp"})` };
                }

                this.extractCookies(wCall.res.headers, cookieMap);
                const html = wCall.res.body || "";
                const doc = new Document(html);
                const csrfEl = doc.selectFirst('meta[name="csrf-token"]');
                const csrfToken = csrfEl ? csrfEl.attr("content") : "";
                if (!csrfToken) {
                    return { ok: false, note: `noCSRF(${useDart ? "dart" : "rhttp"}) len=${html.length}` };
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

                const cookieCount = Object.keys(cookieMap).length;
                const attempts = [
                    { manual: false, body: "" },
                    { manual: true, body: "" },
                    { manual: true, body: {} },
                    { manual: false, body: {} }
                ];

                let sourcesRes = null;
                let useManualCookie = false;
                let postBody = "";
                const postNotes = [];

                for (const att of attempts) {
                    const pCall = await this.safePost(activeClient, sourcesUrl, makeAjaxHeaders(att.manual), att.body);
                    if (pCall.ok && pCall.res.statusCode === 200) {
                        sourcesRes = pCall.res;
                        useManualCookie = att.manual;
                        postBody = att.body;
                        break;
                    }
                    const code = pCall.ok ? `HTTP${pCall.res.statusCode}` : pCall.error;
                    postNotes.push(`${att.manual ? "M" : "N"}/${typeof att.body === "string" ? "s" : "o"}=${code}`);
                }

                if (!sourcesRes) {
                    return {
                        ok: false,
                        note: `srcFail(${useDart ? "dart" : "rhttp"},ck=${cookieCount}): ${postNotes.join(",")}`
                    };
                }

                this.extractCookies(sourcesRes.headers, cookieMap);
                return {
                    ok: true,
                    mode: useDart ? "dart" : "rhttp",
                    activeClient,
                    noRedirectClient,
                    cookieMap,
                    useManualCookie,
                    postBody,
                    makeAjaxHeaders,
                    sourcesBody: sourcesRes.body || ""
                };
            };

            let session = await trySession(false);
            if (!session.ok) {
                diag.push(session.note);
                session = await trySession(true);
            }
            if (!session.ok) {
                diag.push(session.note);
                return diag.map((d) => this.makeDiagVideo(d));
            }

            let sourcesData;
            try {
                sourcesData = JSON.parse(session.sourcesBody);
            } catch (e) {
                return [this.makeDiagVideo(`nonJSON(${session.mode}): ${session.sourcesBody.substring(0, 80)}`)];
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

            if (candidates.length === 0) {
                return [this.makeDiagVideo(`0 tokens (${session.mode}) keys=${Object.keys(sourcesData || {}).join(",")}`)];
            }

            candidates.sort((a, b) => b.priority - a.priority);
            const selected = candidates.slice(0, 5);
            diag.push(`ok(${session.mode}) cands=${candidates.length}`);

            const resolvedTargets = [];
            for (const item of selected) {
                const kind = item.download ? "download" : "stream";
                const unlockUrl = `${this.baseUrl}/watch/${kind}-source/${item.token}`;
                const uCall = await this.safePost(
                    session.activeClient,
                    unlockUrl,
                    session.makeAjaxHeaders(session.useManualCookie),
                    session.postBody
                );
                if (uCall.ok) {
                    this.extractCookies(uCall.res.headers, session.cookieMap);
                }

                const gateUrl = `${this.baseUrl}/watch/${kind}-gate/${item.token}`;
                const gateHeaders = {
                    "User-Agent": this.ua,
                    "Sec-Fetch-Dest": item.download ? "document" : "iframe",
                    "Sec-Fetch-Mode": "navigate",
                    "Sec-Fetch-Site": "same-origin"
                };
                if (session.useManualCookie) {
                    const ck =
