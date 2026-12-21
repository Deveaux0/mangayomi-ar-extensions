const mangayomiSources = [{
    "name": "WitAnime",
    "lang": "ar",
    "baseUrl": "https://witanime.site",
    "apiUrl": "",
    "iconUrl": "https://witanime.site/apple-touch-icon.png",
    "typeSource": "single",
    "itemType": 1,
    "version": "0.0.29",
    "pkgPath": "",
    "notes": "Fix HTTP 404 on /sources with Sec-Fetch/sec-ch-ua headers, players/downloads JSON keys, and cookie merging",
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
            "list": ["Any Server", "Videa", "Yonaplay", "Hgcloud", "StreamWish", "Mp4Upload", "Ok.ru", "Dailymotion", "4Shared", "Mediafire", "Dood", "Streamtape"],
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
        if (res.url) return String(res.url);
        return "";
    }

    sleep(ms) {
        if (typeof setTimeout !== "function") return Promise.resolve();
        return new Promise((resolve) => setTimeout(resolve, ms));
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

    async with429(fn) {
        let call = await fn();
        if (call.ok && call.res.statusCode === 429) {
            await this.sleep(2500);
            call = await fn();
        }
        return call;
    }

    diagRow(msg) {
        return {
            url: `${this.baseUrl}/debug.mp4`,
            quality: `[v29] ${msg}`,
            originalUrl: `${this.baseUrl}/debug.mp4`,
            headers: { "User-Agent": this.ua }
        };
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
        const m = String(html || "").match(/eval\(function\(p,a,c,k,e,d\)[\s\S]*?return p\}\('([\s\S]*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\s\S]*?)'\.split\('\|'\)/);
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
        if (res.statusCode !== 200) throw new Error(`Browse HTTP ${res.statusCode} at ${url}`);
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
        if (res.statusCode !== 200) throw new Error(`Latest HTTP ${res.statusCode} at ${url}`);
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
        if (res.statusCode !== 200) throw new Error(`Search HTTP ${res.statusCode} at ${url}`);
        const doc = new Document(res.body);
        const hasNextPage = doc.selectFirst(`a[href*="page=${page + 1}"], a[href*="page/${page + 1}"]`) !== null;
        return { list: this.parseCards(doc), hasNextPage };
    }

    async getDetail(url) {
        const targetUrl = this.absUrl(url);
        if (!targetUrl) throw new Error(`Invalid detail URL: "${url}"`);
        const res = await new Client().get(targetUrl, this.getHeaders(targetUrl));
        if (res.statusCode !== 200) throw new Error(`Detail HTTP ${res.statusCode} at ${targetUrl}`);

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
            if (!watchUrl) return [this.diagRow(`Bad URL: ${url}`)];

            const trySession = async (useDart) => {
                const mode = useDart ? "dart" : "rhttp";
                let client, noRedir;
                try {
                    client = useDart ? new Client({ "useDartHttpClient": true }) : new Client();
                } catch (e) {
                    return { ok: false, note: `ctor(${mode}):${String(e).substring(0, 60)}` };
                }
                try {
                    noRedir = useDart
                        ? new Client({ "useDartHttpClient": true, "followRedirects": false })
                        : new Client({ "followRedirects": false });
                } catch (e) {
                    noRedir = client;
                }

                const cookies = {};
                const watchHdrs = this.baseHeaders(`${this.baseUrl}/`);
                watchHdrs["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
                watchHdrs["Sec-Fetch-Dest"] = "document";
                watchHdrs["Sec-Fetch-Mode"] = "navigate";
                watchHdrs["Sec-Fetch-Site"] = "same-origin";
                watchHdrs["Sec-Fetch-User"] = "?1";

                const wCall = await this.with429(() => this.safeGet(client, watchUrl, watchHdrs));
                if (!wCall.ok) return { ok: false, note: `watchErr(${mode}):${wCall.error}` };
                if (wCall.res.statusCode !== 200) return { ok: false, note: `watchHTTP=${wCall.res.statusCode}(${mode})` };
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

                // Try manual merged cookies first (exact WitAnime.kt behavior), then native jar
                const attempts = [
                    { manual: true, body: "" },
                    { manual: false, body: "" },
                    { manual: true, body: {} }
                ];
                let sRes = null, useManual = true, postBody = "";
                const errs = [];
                for (const a of attempts) {
                    const p = await this.with429(() => this.safePost(client, sourcesUrl, makeCorsHeaders(a.manual, fetchSite), a.body));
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
            if (!sess.ok) { diag.push(sess.note); sess = await trySession(true); }
            if (!sess.ok) { diag.push(sess.note); return diag.map((d) => this.diagRow(d)); }

            let data;
            try { data = JSON.parse(sess.body); } catch (e) {
                return [this.diagRow(`nonJSON(${sess.mode}): ${sess.body.substring(0, 80)}`)];
            }
            if (data && data.data && !data.players && !data.streams && !data.downloads && !data.files) {
                data = data.data;
            }

            let prefQ = "FHD", prefS = "Any Server";
            try {
                const p = new SharedPreferences();
                prefQ = p.get("pref_quality") || "FHD";
                prefS = p.get("pref_server") || "Any Server";
            } catch (e) {}

            const qRank = { "4K": 2160, "FHD": 1080, "HD": 720, "SD": 480 };
            const cands = [];
            const collect = (group, isDl) => {
                if (!group || typeof group !== "object") return;
                for (const q in group) {
                    if (!Array.isArray(group[q])) continue;
                    for (const s of group[q]) {
                        if (!s || !s.token) continue;
                        const raw = String(s.label || (isDl ? "Download" : "Stream"));
                        const low = raw.toLowerCase();
                        let name = (isDl ? "[DL] " : "") + raw.charAt(0).toUpperCase() + raw.slice(1);
                        if (s.version === "dub") name += " (مدبلج)";
                        if (s.lang && s.lang !== "jp") name += ` [${String(s.lang).toUpperCase()}]`;
                        let prio = (qRank[q] || 0) + (isDl ? 0 : 1000);
                        if (low.includes("mega")) prio -= 50000;
                        if (prefQ !== "Auto" && q.toUpperCase() === prefQ.toUpperCase()) prio += 10000;
                        if (prefS !== "Any Server" && name.toLowerCase().includes(prefS.toLowerCase())) prio += 5000;
                        cands.push({ token: String(s.token), download: isDl, label: `${name} - ${q}`, prio });
                    }
                }
            };

            collect(data.players || data.streams, false);
            if (cands.length === 0) {
                collect(data.downloads || data.files, true);
            }
            if (cands.length === 0) {
                return [this.diagRow(`0 tokens (${sess.mode}) keys=${Object.keys(data || {}).join(",")}`)];
            }

            cands.sort((a, b) => b.prio - a.prio);
            const selected = cands.slice(0, 5);
            diag.push(`ok(${sess.mode}) cands=${cands.length}`);

            const targets = [];
            for (let idx = 0; idx < selected.length; idx++) {
                const item = selected[idx];
                if (idx > 0) await this.sleep(350);

                const kind = item.download ? "download" : "stream";
                const authUrl = `${this.baseUrl}/watch/${kind}-source/${item.token}`;
                const uCall = await this.with429(() =>
                    this.safePost(sess.client, authUrl, sess.makeCorsHeaders(sess.useManual, "same-origin"), sess.postBody)
                );
                if (!uCall.ok || (uCall.res.statusCode !== 200 && uCall.res.statusCode !== 204)) {
                    diag.push(`${item.label}: u=${uCall.ok ? uCall.res.statusCode : uCall.error}`);
                    continue;
                }
                this.extractCookies(uCall.res.headers, sess.cookies);

                // Gate refuses requests that carry a Referer header
                const gUrl = `${this.baseUrl}/watch/${kind}-gate/${item.token}`;
                const gHdrs = this.baseHeaders(null);
                gHdrs["Accept"] = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
                gHdrs["Sec-Fetch-Dest"] = item.download ? "document" : "iframe";
                gHdrs["Sec-Fetch-Mode"] = "navigate";
                gHdrs["Sec-Fetch-Site"] = "same-origin";
                if (sess.useManual) {
                    const ck = this.cookieHeader(sess.cookies);
                    if (ck) gHdrs["Cookie"] = ck;
                }

                let gCall = await this.with429(() => this.safeGet(sess.noRedir, gUrl, gHdrs));
                if (!gCall.ok && sess.noRedir !== sess.client) {
                    gCall = await this.with429(() => this.safeGet(sess.client, gUrl, gHdrs));
                }
                if (!gCall.ok) { diag.push(`${item.label}: gErr=${gCall.error}`); continue; }

                const gRes = gCall.res;
                const loc = this.getHeader(gRes.headers, "location");
                const finalU = this.getResUrl(gRes);
                let hosterUrl = loc ? this.absUrl(loc) : "";
                if (!hosterUrl && finalU && !finalU.includes("/watch/")) hosterUrl = this.absUrl(finalU);
                if (!hosterUrl && gRes.body) {
                    const el = new Document(gRes.body).selectFirst("iframe[src], iframe[data-src], video[src], source[src]");
                    if (el) hosterUrl = this.absUrl(el.attr("src") || el.attr("data-src") || el.getSrc || "");
                }

                diag.push(`${item.label}: u=${uCall.res.statusCode} g=${gRes.statusCode} h=${hosterUrl ? this.getHost(hosterUrl) : "none"}`);
                targets.push({ hosterUrl, body: gRes.body || "", finalU: finalU || hosterUrl || gUrl, label: item.label });
            }

            const withTimeout = (p, ms) => (typeof setTimeout === "function"
                ? Promise.race([p, new Promise((r) => setTimeout(() => r([]), ms))])
                : p);

            const extracted = await Promise.all(targets.map((t) => withTimeout((async () => {
                let out = [];
                if (t.hosterUrl && !t.hosterUrl.includes("/watch/")) out = await this.extractHoster(t.hosterUrl, t.label);
                if ((!out || out.length === 0) && t.body) out = await this.extractFromBody(t.body, t.finalU, t.label);
                return out || [];
            })(), 12000)));

            const videos = [];
            const seen = {};
            for (const grp of extracted) {
                if (!Array.isArray(grp)) continue;
                for (const v of grp) {
                    if (!v || !v.url || seen[v.url]) continue;
                    seen[v.url] = true;
                    videos.push(v);
                }
            }
            if (videos.length === 0) return diag.slice(0, 6).map((d) => this.diagRow(d));
            return videos;
        } catch (err) {
            return [this.diagRow(`FATAL: ${String(err).substring(0, 120)}`)];
        }
    }

    async extractHoster(url, label) {
        const host = this.getHost(url);
        const wish = ["streamwish", "hgcloud.to", "hgplaycdn.com", "hglamioz.com", "niramirus.com", "playnixes.com", "medixiru.com", "hanerix.com", "audinifer.com", "vibuxer.com", "masukestin.com", "lulustream", "lulu"];
        try {
            if (host.includes("yonaplay")) return await this.extractYonaplay(url, label);
            for (const w of wish) {
                if (host.includes(w) || url.includes(w)) {
                    const norm = url.replace("hgcloud.to", "hgplaycdn.com").replace("streamwish.to", "hgplaycdn.com").replace("streamwish.com", "hgplaycdn.com").replace("lulustream.com", "hgplaycdn.com");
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
            if (url.includes(".m3u8") || url.includes(".mp4") || url.includes(".mkv")) {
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
        if (html.includes("go_to_player(")) return await this.parseYonaplay(html, label);
        if (html.includes('id="downloadButton"') && html.includes("mediafire")) return this.parseMediafire(html, label);
        if (html.includes("_xt") && html.includes("videa")) {
            const vm = (pageUrl + " " + html).match(/(?:\?v=|player\/v\/|videok\/[^\-]+\-)([A-Za-z0-9_-]{8,})/);
            if (vm) return await this.parseVidea(html, vm[1], label);
        }
        if (html.includes("player.src(") || html.includes("mp4upload")) {
            const r = this.parseMp4Upload(html, label);
            if (r.length) return r;
        }
        if (html.includes("eval(function(p,a,c,k,e,d)")) {
            const r = await this.parseStreamWish(html, pageUrl, label);
            if (r.length) return r;
        }
        if (html.includes("ondemandHls") || html.includes("hlsManifestUrl")) {
            const r = this.parseOkru(html, label);
            if (r.length) return r;
        }
        if (html.includes("robotlink")) {
            const r = this.parseStreamtape(html, label);
            if (r.length) return r;
        }
        const dm = html.replace(/\\\//g, "/").match(/https?:\/\/[^\s"'<>\\]+\.(?:m3u8|mp4)(?:\?[^\s"'<>\\]*)?/i);
        if (dm && !/\.vtt|\.srt|trailer|promo|ads/i.test(dm[0])) {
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
            const out = await this.extractHoster(sub, `${label} (Yona)`);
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
        let master = "";
        const idx = p.indexOf("links=");
        if (idx !== -1) {
            const start = p.indexOf("{", idx);
            let depth = 0, end = -1;
            for (let i = start; i < p.length; i++) {
                if (p[i] === "{") depth++;
                else if (p[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
            }
            if (end !== -1) {
                try {
                    const obj = JSON.parse(p.substring(start, end + 1));
                    master = obj.hls2 || obj.hls3 || obj.hls4 || "";
                } catch (e) {}
            }
        }
        if (!master) {
            const fm = p.match(/file\s*:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/);
            if (fm) master = fm[1];
        }
        if (!master) return [];
        const pHost = this.getHost(pageUrl) || "hgplaycdn.com";
        if (master.startsWith("/")) master = "https://" + pHost + master;
        return [{ url: master, quality: `${label} (HLS)`, originalUrl: master, headers: { "User-Agent": this.ua, "Referer": `https://${pHost}/` } }];
    }

    async extractMp4Upload(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": "https://mp4upload.com/" });
        if (!c.ok || c.res.statusCode !== 200 || c.res.body.includes("File was deleted") || c.res.body.includes("File Not Found")) return [];
        return this.parseMp4Upload(c.res.body, label);
    }

    parseMp4Upload(html, label) {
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
            quality: `${label} (${rm ? rm[1] + "p" : "MP4"})`,
            originalUrl: sm[1],
            headers: { "User-Agent": this.ua, "Referer": "https://mp4upload.com/" }
        }];
    }

    async extractVidea(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (!c.ok || c.res.statusCode !== 200) return [];
        const vm = url.match(/(?:\?v=|player\/v\/|videok\/[^\-]+\-)([^?#&]+)/);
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
            "User-Agent": this.ua, "Referer": `${this.baseUrl}/`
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
        for (const tag of (xml.match(/<video_source[^>]*>([\s\S]*?)<\/video_source>/g) || [])) {
            const um = tag.match(/<video_source[^>]*>([\s\S]*?)<\/video_source>/);
            let vu = um ? um[1].trim() : "";
            if (!vu) continue;
            if (vu.startsWith("//")) vu = "https:" + vu;
            const nm = tag.match(/name="([^"]+)"/);
            const em = tag.match(/exp="([^"]+)"/);
            const n = nm ? nm[1] : "Video";
            if (nm && em) {
                const hm = xml.match(new RegExp(`<hash_value_${n}>([^<]+)<\\/hash_value_${n}>`));
                if (hm) vu += (vu.includes("?") ? "&" : "?") + `md5=${hm[1].trim()}&expires=${em[1]}`;
            }
            out.push({ url: vu, quality: `${label} (${n})`, originalUrl: vu, headers: { "User-Agent": this.ua } });
        }
        return out;
    }

    async extractOkru(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": "https://ok.ru/" });
        return (c.ok && c.res.statusCode === 200) ? this.parseOkru(c.res.body, label) : [];
    }

    parseOkru(html, label) {
        const u = html.replace(/&quot;/g, '"').replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/\\"/g, '"');
        const out = [];
        const hm = u.match(/"(?:hlsManifestUrl|ondemandHls)"\s*:\s*"(https?:\/\/[^"]+)"/);
        if (hm) out.push({ url: hm[1], quality: `${label} (HLS)`, originalUrl: hm[1], headers: { "User-Agent": this.ua, "Referer": "https://ok.ru/" } });
        const re = /"name"\s*:\s*"(full|hd|sd|low)"\s*,\s*"url"\s*:\s*"(https?:\/\/[^"]+)"/g;
        const map = { full: "1080p", hd: "720p", sd: "480p", low: "360p" };
        let m;
        while ((m = re.exec(u)) !== null) {
            out.push({ url: m[2], quality: `${label} (${map[m[1]] || m[1]})`, originalUrl: m[2], headers: { "User-Agent": this.ua, "Referer": "https://ok.ru/" } });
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
            if (mu) return [{ url: mu, quality: `${label} (Auto)`, originalUrl: mu, headers: { "User-Agent": this.ua, "Referer": "https://www.dailymotion.com/" } }];
        } catch (e) {}
        return [];
    }

    async extractFourShared(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua, "Referer": `${this.baseUrl}/` });
        if (!c.ok || c.res.statusCode !== 200) return [];
        const srcEl = new Document(c.res.body).selectFirst("source");
        let vu = srcEl ? (srcEl.attr("src") || "") : "";
        if (!vu) {
            const m = c.res.body.match(/<source[^>]*src=["']([^"']+)["']/i);
            if (m) vu = m[1];
        }
        return vu ? [{ url: vu, quality: label, originalUrl: vu, headers: { "User-Agent": this.ua } }] : [];
    }

    async extractMediafire(url, label) {
        const c = await this.safeGet(new Client(), url, { "User-Agent": this.ua });
        return (c.ok && c.res.statusCode === 200) ? this.parseMediafire(c.res.body, label) : [];
    }

    parseMediafire(html, label) {
        const doc = new Document(html);
        const btn = doc.selectFirst("a#downloadButton") || doc.selectFirst('a[href*="download"]');
        const vu = btn ? (btn.getHref || btn.attr("href") || "") : "";
        return vu ? [{ url: vu, quality: label, originalUrl: vu, headers: { "User-Agent": this.ua } }] : [];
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
}
// END OF WITANIME v0.0.29
