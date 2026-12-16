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
 *  - Requests are paced (single-thread executor + minimum spacing) and a 429
 *    gets one backed-off retry, because Yahoo rate-limits bursts hard.
 * Errors are returned as {ok:false, error:"…"} per symbol; the web layer keeps
 * the last cached price and says so.
 */
@CapacitorPlugin(name = "MarketData")
class MarketDataPlugin : Plugin() {
    private val exec = Executors.newSingleThreadExecutor { r -> Thread(r, "market-data") }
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
        return JSObject()
            .put("ok", true)
            .put("symbol", resolved ?: JSONObject.NULL)
            .put("resolvedSymbol", resolved ?: JSONObject.NULL)
            .put("price", q.price)
            .put("prevClose", q.prevClose ?: JSONObject.NULL)
            .put("dayChange", q.prevClose?.let { q.price - it } ?: JSONObject.NULL)
            .put("dayChangePct", q.prevClose?.let { (q.price - it).toDouble() / it * 100 } ?: JSONObject.NULL)
            .put("marketTime", q.marketTime ?: JSONObject.NULL)
            .put("exchange", q.exchange ?: JSONObject.NULL)
            .put("name", q.name ?: JSONObject.NULL)
            .put("points", pts)
    }

    private fun chartUrl(symbol: String, range: String, interval: String) =
        "https://query2.finance.yahoo.com/v8/finance/chart/" +
            URLEncoder.encode(symbol, "UTF-8") + "?range=$range&interval=$interval"

    /** Try the requested symbol, then the other Indian exchange suffix on 404/empty. */
    private fun fetchQuote(symbol: String, range: String, interval: String): Quote {
        var lastErr = "no data for $symbol"
        for (cand in YahooSymbols.candidates(symbol)) {
            try {
                val q = MarketParser.parseChart(fetchJson(chartUrl(cand, range, interval)))
                if (q != null) return if (q.symbol != null) q else q.copy(symbol = cand)
                lastErr = "no data for $cand — check the symbol"
            } catch (e: HttpStatusException) {
                lastErr = e.message ?: "network error"
                if (e.code == 429) break // the other suffix would be rate-limited too
                if (e.code != 404) throw e
            } catch (e: IOException) {
                lastErr = e.message ?: "network error"
            }
        }
        throw IOException(lastErr)
    }

    @PluginMethod
    fun fetchChart(call: PluginCall) = bg(call) {
        val symbol = (call.getString("symbol") ?: "").trim()
        val range = call.getString("range") ?: "1mo"
        val interval = call.getString("interval") ?: "1d"
        if (symbol.isEmpty()) { call.resolve(errResult("missing symbol")); return@bg }
        try {
            call.resolve(quoteToJs(fetchQuote(symbol, range, interval)))
        } catch (e: IOException) {
            call.resolve(errResult(e.message ?: "network error"))
        }
    }

    @PluginMethod
    fun fetchMany(call: PluginCall) = bg(call) {
        val arr = call.getArray("symbols") ?: JSArray()
        val range = call.getString("range") ?: "5d"
        val interval = call.getString("interval") ?: "15m"
        val results = JSObject()
        for (i in 0 until arr.length()) {
            val sym = arr.optString(i).trim()
            if (sym.isEmpty()) continue
            try {
                results.put(sym, quoteToJs(fetchQuote(sym, range, interval)))
            } catch (e: IOException) {
                results.put(sym, errResult(e.message ?: "network error"))
            }
            if (i < arr.length() - 1) try { Thread.sleep(400) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }
        }
        call.resolve(JSObject().put("results", results))
    }

    @PluginMethod
    fun search(call: PluginCall) = bg(call) {
        val q = (call.getString("query") ?: "").trim()
        if (q.isEmpty()) { call.resolve(JSObject().put("results", JSArray())); return@bg }
        try {
            val url = "https://query2.finance.yahoo.com/v1/finance/search?q=" +
                URLEncoder.encode(q, "UTF-8") + "&quotesCount=10&newsCount=0"
            val hits = MarketParser.parseSearch(fetchJson(url))
            val arr = JSArray()
            hits.forEach { h ->
                arr.put(JSObject().put("symbol", h.symbol).put("name", h.name)
                    .put("exchange", h.exchange).put("type", h.type))
            }
            call.resolve(JSObject().put("results", arr))
        } catch (e: IOException) {
            call.resolve(errResult(e.message ?: "search unavailable"))
        }
    }
}

private fun Double.ceilToInt() = Math.ceil(this).toInt()

/** Exchange-suffix fallbacks, pure and unit-testable. */
object YahooSymbols {
    fun candidates(symbol: String): List<String> {
        val s = symbol.trim().uppercase()
        if (s.isEmpty()) return emptyList()
        return when {
            s.endsWith(".BO") -> listOf(s, s.dropLast(3) + ".NS")
            s.endsWith(".NS") -> listOf(s, s.dropLast(3) + ".BO")
            else -> listOf("$s.NS", "$s.BO")
        }
    }
}
