package com.samiulla.glassfinance.market

import android.util.Log
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

/** Yahoo Finance (free, keyless) market data for NSE/BSE.
 *
 * Network work happens here — never in the WebView — so the app's CSP and CORS
 * rules are irrelevant, and no API key exists in frontend code. The free Yahoo
 * quotes are typically delayed ~15 minutes versus the exchange; the web layer
 * labels them "Delayed" and never calls them real-time.
 *
 * Live-price robustness (v7.4):
 *  - Yahoo expects a cookie + crumb session. We fetch an A3 cookie from
 *    fc.yahoo.com, exchange it for a crumb at v1/test/getcrumb, and send both
 *    (Cookie header + ?crumb=) on chart/search requests. A 401/403 invalidates
 *    the session and retries once with a fresh one; if the crumb flow fails we
 *    still try the request bare rather than giving up.
 *  - Some stocks answer on only one exchange (e.g. BSE Ltd: BSE.BO is 404,
 *    BSE.NS works). On a 404 / empty response we retry the other suffix and
 *    report the symbol that actually answered as resolvedSymbol, which the
 *    web layer remembers so later fetches go straight there.
 *  - Charts try query2 first, then query1 (the same Yahoo service on a second
 *    host) when the first host fails, so one blocked host does not stop prices;
 *    search uses the same two-host order.
 *  - fetchMany optionally tries EODHD (documented API) first per symbol when
 *    the user has saved their own EODHD key on the phone — passed per call,
 *    never bundled in the app. Any EODHD failure, including free-plan quota,
 *    falls back to Yahoo for that symbol. Charts and search stay on Yahoo.
 *  - Requests are paced (single-thread executor + minimum spacing) and a 429
 *    gets one backed-off retry, because Yahoo rate-limits bursts hard.
 * Errors are returned as {ok:false, error:"…"} per symbol; the web layer keeps
 * the last cached price and says so.
 */
@CapacitorPlugin(name = "MarketData")
class MarketDataPlugin : Plugin() {
    private val exec = Executors.newSingleThreadExecutor { r -> Thread(r, "market-data") }
    private val keys by lazy { SecureKeys(context) }
    private val ua = "Mozilla/5.0 (Linux; Android 15; Poco M6 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"

    // --- Yahoo cookie/crumb session (guarded by sessionLock; plugin runs on one thread) ---
    private val sessionLock = Any()
    private val cookies = LinkedHashMap<String, String>()
    @Volatile private var crumb: String? = null
    @Volatile private var lastRequestAt = 0L

    private fun bg(call: PluginCall, block: () -> Unit) = exec.execute {
        try { block() } catch (e: Exception) {
            Log.w("MarketData", "fetch failed", e)
            call.reject(e.message ?: e.javaClass.simpleName)
        }
    }

    private fun errResult(msg: String) = JSObject().put("ok", false).put("error", msg)

    private class HttpStatusException(val code: Int, msg: String) : IOException(msg)

    /** Keep Yahoo requests paced so a burst of symbols does not trip its 429s. */
    private fun pace() {
        val wait = 350L - (System.currentTimeMillis() - lastRequestAt)
        if (wait > 0) try { Thread.sleep(wait) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
        lastRequestAt = System.currentTimeMillis()
    }

    private fun captureCookies(conn: HttpURLConnection) {
        try {
            for ((key, values) in conn.headerFields) {
                if (key == null || !key.equals("set-cookie", true) || values == null) continue
                for (raw in values) {
                    val pair = raw.substringBefore(";").trim()
                    val eq = pair.indexOf('=')
                    if (eq > 0) synchronized(sessionLock) { cookies[pair.substring(0, eq).trim()] = pair.substring(eq + 1).trim() }
                }
            }
        } catch (_: Exception) { /* cookies are best-effort */ }
    }

    private fun cookieHeader(): String? = synchronized(sessionLock) {
        if (cookies.isEmpty()) null else cookies.entries.joinToString("; ") { "${it.key}=${it.value}" }
    }

    private fun open(url: String, accept: String): HttpURLConnection {
        pace()
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10_000
            readTimeout = 15_000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", ua)
            setRequestProperty("Accept", accept)
            setRequestProperty("Referer", "https://finance.yahoo.com/")
            cookieHeader()?.let { setRequestProperty("Cookie", it) }
        }
        return conn
    }

    /** Ensure we hold an A3 cookie + crumb. Never throws: a bare request is still worth trying. */
    private fun ensureSession(force: Boolean = false) {
        synchronized(sessionLock) {
            if (!force && crumb != null && cookies.containsKey("A3")) return
            if (force) { crumb = null; cookies.clear() }
        }
        try {
            // fc.yahoo.com answers 404 but plants the A3 cookie we need.
            open("https://fc.yahoo.com/", "text/html").run { captureCookies(this); try { inputStream?.close() } catch (_: Exception) {}; disconnect() }
        } catch (_: Exception) { /* fall through to crumb attempt */ }
        try {
            val conn = open("https://query2.finance.yahoo.com/v1/test/getcrumb", "text/plain")
            captureCookies(conn)
            if (conn.responseCode in 200..299) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }.trim()
                if (body.length >= 5 && !body.contains("<")) synchronized(sessionLock) { crumb = body }
            }
            conn.disconnect()
        } catch (_: Exception) { /* bare requests may still work */ }
    }

    private fun invalidateSession() = synchronized(sessionLock) { crumb = null; cookies.clear() }

    private fun withCrumb(url: String): String {
        val c = crumb ?: return url
        val sep = if (url.contains("?")) "&" else "?"
        return url + sep + "crumb=" + URLEncoder.encode(c, "UTF-8")
    }

    private fun readJson(conn: HttpURLConnection): JSONObject {
        captureCookies(conn)
        val code = conn.responseCode
        if (code == 429) throw HttpStatusException(code, "rate-limited (429) — try again in a minute")
        if (code == 401 || code == 403) throw HttpStatusException(code, "provider blocked this request ($code)")
        if (code == 404) throw HttpStatusException(code, "unknown symbol (404)")
        if (code !in 200..299) throw HttpStatusException(code, "provider HTTP $code")
        val body = conn.inputStream.bufferedReader().use { it.readText() }
        return JSONObject(body)
    }

    /** GET JSON with a crumb session, one fresh-session retry on 401/403, one backed-off retry on 429/5xx. */
    private fun fetchJson(url: String): JSONObject {
        ensureSession()
        var attempt = 0
        while (true) {
            try {
                val conn = open(withCrumb(url), "application/json")
                try { return readJson(conn) } finally { conn.disconnect() }
            } catch (e: HttpStatusException) {
                attempt++
                val retryable = e.code == 401 || e.code == 403 || e.code == 429 || e.code >= 500
                if (!retryable || attempt > 1) throw e
                if (e.code == 401 || e.code == 403) { invalidateSession(); ensureSession(force = true) }
                else try { Thread.sleep(1800) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
            }
        }
    }

    private fun quoteToJs(q: Quote): JSObject {
        val pts = JSArray()
        val last = q.points.size
        val step = if (last > 800) (last / 800.0).ceilToInt() else 1
        var i = 0
        while (i < last) {
            val p = q.points[i]
            pts.put(JSObject().put("t", p.t).put("c", p.c))
            i += step
        }
        val resolved = q.symbol
        // Defence in depth: a zero prevClose must never reach the bridge (it would
        // divide-by-zero the day % into Infinity). Parsers already drop non-positive
        // values, but no quote shape should be able to reintroduce one.
        val prev = q.prevClose?.takeIf { it > 0 }
        val dayPct = prev?.let { (q.price - it).toDouble() / it * 100 }?.takeIf { it.isFinite() }
        return JSObject()
            .put("ok", true)
            .put("symbol", resolved ?: JSONObject.NULL)
            .put("resolvedSymbol", resolved ?: JSONObject.NULL)
            .put("price", q.price)
            .put("prevClose", prev ?: JSONObject.NULL)
            .put("dayChange", prev?.let { q.price - it } ?: JSONObject.NULL)
            .put("dayChangePct", dayPct ?: JSONObject.NULL)
            .put("marketTime", q.marketTime ?: JSONObject.NULL)
            .put("exchange", q.exchange ?: JSONObject.NULL)
            .put("name", q.name ?: JSONObject.NULL)
            .put("source", q.source)
            .put("kind", ProviderOrder.kind(q.source))
            .put("points", pts)
    }

    private val yahooHosts = listOf("query2.finance.yahoo.com", "query1.finance.yahoo.com")

    private fun chartUrl(symbol: String, range: String, interval: String, host: String = "query2.finance.yahoo.com") =
        "https://$host/v8/finance/chart/" +
            URLEncoder.encode(symbol, "UTF-8") + "?range=$range&interval=$interval"

    /** Try the requested symbol, then the other Indian exchange suffix on
     *  404/empty, on query2 first and query1 second. The symbol (including
     *  "&", e.g. M&M.NS) is URL-encoded per request, which Yahoo expects. */
    private fun fetchQuote(symbol: String, range: String, interval: String): Quote {
        var lastErr = "no data for $symbol"
        var rateLimited = false
        for (cand in YahooSymbols.candidates(symbol)) {
            if (rateLimited) break
            for (host in yahooHosts) {
                try {
                    val q = MarketParser.parseChart(fetchJson(chartUrl(cand, range, interval, host)))
                    if (q != null) return if (q.symbol != null) q else q.copy(symbol = cand)
                    lastErr = "no data for $cand — check the symbol"
                } catch (e: HttpStatusException) {
                    lastErr = e.message ?: "network error"
                    if (e.code == 429) { rateLimited = true; break }
                } catch (e: IOException) {
                    lastErr = e.message ?: "network error"
                } catch (e: Exception) {
                    // Malformed JSON/shape from one host: try the next host/symbol instead
                    // of escaping and rejecting the whole fetchMany batch.
                    lastErr = e.message ?: "bad response"
                }
            }
        }
        throw IOException(lastErr)
    }

    /** EODHD delayed quote for a Yahoo-style symbol, or null. The user's own
     *  token (saved on-device, passed per call) goes in an Authorization
     *  header so it never appears in a URL. Any failure — quota, entitlement,
     *  network — returns null and the caller falls back to Yahoo. */
    private fun fetchEodhdQuote(symbol: String, token: String): Quote? {
        for (tick in EodhdSymbols.tickers(symbol)) {
            try {
                val conn = (URL("https://eodhd.com/api/real-time/" + URLEncoder.encode(tick, "UTF-8") + "?fmt=json")
                    .openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10_000
                    readTimeout = 15_000
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", ua)
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }
                val q = try {
                    if (conn.responseCode in 200..299) {
                        MarketParser.parseEodhd(JSONObject(conn.inputStream.bufferedReader().use { it.readText() }), symbol)
                    } else null
                } finally { conn.disconnect() }
                if (q != null) return q
            } catch (_: Exception) { /* try the other exchange, then Yahoo */ }
        }
        return null
    }

    @PluginMethod
    fun fetchChart(call: PluginCall) = bg(call) {
        val symbol = (call.getString("symbol") ?: "").trim()
        val range = call.getString("range") ?: "1mo"
        val interval = call.getString("interval") ?: "1d"
        if (symbol.isEmpty()) { call.resolve(errResult("missing symbol")); return@bg }
        try {
            call.resolve(quoteToJs(fetchQuote(symbol, range, interval)))
        } catch (e: Exception) {
            call.resolve(errResult(e.message ?: "network error"))
        }
    }

    /** Upstox LTP for many symbols in one batched call. Returns quotes keyed by symbol; empty on any failure
     *  (the caller then falls through to EODHD / Yahoo for those symbols). */
    private fun fetchUpstox(isinBySymbol: Map<String, String>, token: String): Map<String, Quote> {
        val byKey = LinkedHashMap<String, String>()
        isinBySymbol.forEach { (sym, isin) -> UpstoxApi.keyFor(sym, isin)?.let { byKey[it] = sym } }
        if (byKey.isEmpty()) return emptyMap()
        val out = LinkedHashMap<String, Quote>()
        for (chunk in byKey.entries.chunked(UpstoxApi.MAX_BATCH)) {
            val m = chunk.associate { it.key to it.value }
            try {
                val conn = (URL(UpstoxApi.ltpUrl(m.keys)).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"; connectTimeout = 10_000; readTimeout = 15_000
                    setRequestProperty("Accept", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }
                try {
                    val code = conn.responseCode
                    val body = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
                    out.putAll(UpstoxApi.parseLtp(body, m))
                } finally { conn.disconnect() }
            } catch (e: Exception) {
                // One bad chunk must not discard quotes already fetched; the caller
                // falls through to EODHD/Yahoo for the symbols this chunk missed.
                Log.w("MarketData", "upstox chunk failed: ${e.javaClass.simpleName}")
            }
        }
        return out
    }

    @PluginMethod
    fun fetchMany(call: PluginCall) = bg(call) {
        val arr = call.getArray("symbols") ?: JSArray()
        val range = call.getString("range") ?: "5d"
        val interval = call.getString("interval") ?: "15m"
        val isinObj = call.getObject("isins") ?: JSObject()
        val isins = HashMap<String, String>()
        // Normalise keys (trim/uppercase) so a symbol spelled " reliance.ns " still
        // matches its ISIN entry instead of crashing the lookup below.
        isinObj.keys().forEach { k -> isinObj.optString(k).takeIf { UpstoxApi.validIsin(it) }?.let { isins[k.trim().uppercase()] = it.trim().uppercase() } }
        // Keys come only from the Keystore; a legacy per-call token is still honoured once (older web bundle).
        val eodhdToken = keys.get("eodhd") ?: call.getString("eodhdToken")?.trim().orEmpty().ifEmpty { null }
        val upstoxToken = keys.get("upstox")
        val syms = (0 until arr.length()).map { arr.optString(it).trim() }.filter { it.isNotEmpty() }
        val live: Map<String, Quote> = if (upstoxToken != null) {
            val want = syms.mapNotNull { sym -> isins[sym.trim().uppercase()]?.let { sym to it } }.toMap()
            try { fetchUpstox(want, upstoxToken) } catch (e: Exception) { Log.w("MarketData", "upstox failed: ${e.javaClass.simpleName}"); emptyMap() }
        } else emptyMap()
        val results = JSObject()
        syms.forEachIndexed { i, sym ->
            val q0 = live[sym]
            if (q0 != null) { results.put(sym, quoteToJs(q0)); return@forEachIndexed }
            try {
                val eod = if (eodhdToken != null) fetchEodhdQuote(sym, eodhdToken) else null
                results.put(sym, quoteToJs(eod ?: fetchQuote(sym, range, interval)))
            } catch (e: Exception) {
                // Per-symbol failure only: one bad symbol/response must not reject the
                // whole batch and mark every other holding "not updated".
                results.put(sym, errResult(e.message ?: "network error"))
            }
            if (i < syms.size - 1) try { Thread.sleep(400) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
        }
        call.resolve(JSObject().put("results", results))
    }

    /** Save (or with an empty key, delete) a market-data key in the Keystore. Only "upstox" and "eodhd". */
    @PluginMethod
    fun setKey(call: PluginCall) = bg(call) {
        val p = call.getString("provider") ?: ""
        if (p != "upstox" && p != "eodhd") { call.reject("unknown provider"); return@bg }
        keys.put(p, call.getString("key"))
        call.resolve(JSObject().put("ok", true).put("saved", keys.has(p)))
    }

    /** Which keys exist (never the keys themselves). */
    @PluginMethod
    fun keyStatus(call: PluginCall) = bg(call) {
        call.resolve(JSObject().put("upstox", keys.has("upstox")).put("eodhd", keys.has("eodhd")))
    }

    /** Settings → Market data → Test: one real request through one provider, no fallback. */
    @PluginMethod
    fun testProvider(call: PluginCall) = bg(call) {
        val p = call.getString("provider") ?: "yahoo"
        val sym = (call.getString("symbol") ?: "RELIANCE.NS").trim()
        val isin = call.getString("isin") ?: "INE002A01018"
        try {
            val q: Quote? = when (p) {
                "upstox" -> { val t = keys.get("upstox") ?: throw ProviderError(ProviderError.Kind.NO_KEY, "no Upstox token saved"); fetchUpstox(mapOf(sym to isin), t)[sym] }
                "eodhd" -> { val t = keys.get("eodhd") ?: throw ProviderError(ProviderError.Kind.NO_KEY, "no EODHD key saved"); fetchEodhdQuote(sym, t) }
                else -> fetchQuote(sym, "5d", "15m")
            }
            call.resolve(if (q != null) quoteToJs(q) else errResult("no price returned"))
        } catch (e: Exception) {
            call.resolve(errResult(e.message ?: e.javaClass.simpleName))
        }
    }

    @PluginMethod
    fun search(call: PluginCall) = bg(call) {
        val q = (call.getString("query") ?: "").trim()
        if (q.isEmpty()) { call.resolve(JSObject().put("results", JSArray())); return@bg }
        try {
            var hits: List<MarketParser.SearchHit> = emptyList()
            var answered = false
            var lastErr: Exception? = null
            for (host in yahooHosts) {
                try {
                    val url = "https://$host/v1/finance/search?q=" +
                        URLEncoder.encode(q, "UTF-8") + "&quotesCount=10&newsCount=0"
                    hits = MarketParser.parseSearch(fetchJson(url))
                    answered = true
                    if (hits.isNotEmpty()) break
                } catch (e: Exception) { lastErr = e }
            }
            if (!answered) throw lastErr ?: IOException("search unavailable")
            val arr = JSArray()
            hits.forEach { h ->
                arr.put(JSObject().put("symbol", h.symbol).put("name", h.name)
                    .put("exchange", h.exchange).put("type", h.type))
            }
            call.resolve(JSObject().put("results", arr))
        } catch (e: Exception) {
            call.resolve(errResult(e.message ?: "search unavailable"))
        }
    }
}

private fun Double.ceilToInt() = Math.ceil(this).toInt()
