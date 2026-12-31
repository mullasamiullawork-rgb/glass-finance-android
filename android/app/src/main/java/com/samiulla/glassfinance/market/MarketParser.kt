package com.samiulla.glassfinance.market

import org.json.JSONObject

/** One parsed Yahoo Finance chart response. Prices are paise (rupees × 100). */
data class Quote(
    val price: Long,
    val prevClose: Long?,
    val marketTime: Long?,
    val exchange: String?,
    val name: String?,
    val points: List<Point>,
    val symbol: String? = null,
    val source: String = "yahoo",
) {
    data class Point(val t: Long, val c: Long)
}

/** Pure parser for Yahoo Finance v8 chart JSON. No Android types — unit-testable on the JVM.
 *  Kept in parity with the JS mirror (GF.parseYahooChart) and tested against the same fixture. */
object MarketParser {
    /** Positive paise for a meta field, or null when missing/null/zero/non-finite. */
    private fun positivePaise(meta: JSONObject, key: String): Long? {
        if (!meta.has(key) || meta.isNull(key)) return null
        val v = meta.optDouble(key, Double.NaN)
        if (!(v > 0)) return null // also rejects NaN
        return Math.round(v * 100).takeIf { it > 0 }
    }

    fun parseChart(json: JSONObject): Quote? {
        val chart = json.optJSONObject("chart") ?: return null
        val result = chart.optJSONArray("result") ?: return null
        if (result.length() == 0) return null
        val r = result.optJSONObject(0) ?: return null
        val meta = r.optJSONObject("meta") ?: JSONObject()
        val indicators = r.optJSONObject("indicators") ?: JSONObject()
        val quoteArr = indicators.optJSONArray("quote") ?: return null
        if (quoteArr.length() == 0) return null
        val quote = quoteArr.optJSONObject(0) ?: return null
        val closes = quote.optJSONArray("close") ?: return null
        val ts = r.optJSONArray("timestamp") ?: return null
        val pts = ArrayList<Quote.Point>()
        val n = minOf(ts.length(), closes.length())
        for (i in 0 until n) {
            if (closes.isNull(i)) continue
            val c = closes.optDouble(i, Double.NaN)
            val t = ts.optLong(i)
            val paise = if (c > 0) Math.round(c * 100) else 0L // NaN/0/non-positive never becomes a point
            if (t > 0 && paise > 0) pts.add(Quote.Point(t, paise))
        }
        // A present-but-zero (or JSON-null) regularMarketPrice is not a ₹0 quote: fall back
        // to the last chart point, and only an all-unusable answer is no quote at all.
        val price: Long? = positivePaise(meta, "regularMarketPrice") ?: pts.lastOrNull()?.c
        if (price == null) return null
        // previousClose is yesterday's close; chartPreviousClose is the close before
        // this chart range began (days earlier for a 5d chart). Prefer previousClose,
        // or day change silently becomes a multi-day change. Mirrors GF.parseYahooChart.
        // A zero/null previousClose is unusable (it would also divide-by-zero the day %),
        // so it falls through to chartPreviousClose, then to no day change.
        val prev: Long? = positivePaise(meta, "previousClose") ?: positivePaise(meta, "chartPreviousClose")
        return Quote(
            price = price,
            prevClose = prev,
            marketTime = if (meta.has("regularMarketTime")) meta.optLong("regularMarketTime").takeIf { it > 0 } else null,
            exchange = meta.optString("exchangeName").ifEmpty { meta.optString("exchange") }.ifEmpty { null },
            name = meta.optString("longName").ifEmpty { meta.optString("shortName") }.ifEmpty { null },
            points = pts,
            symbol = meta.optString("symbol").ifEmpty { null },
        )
    }

    data class SearchHit(val symbol: String, val name: String, val exchange: String, val type: String)

    fun parseSearch(json: JSONObject): List<SearchHit> {
        val out = ArrayList<SearchHit>()
        val quotes = json.optJSONArray("quotes") ?: return out
        for (i in 0 until quotes.length()) {
            val q = quotes.optJSONObject(i) ?: continue
            val sym = q.optString("symbol")
            if (sym.isEmpty()) continue
            val exch = q.optString("exchange")
            // This app tracks NSE/BSE only: map the Indian exchanges and skip
            // foreign hits (same-name listings abroad) instead of offering them.
            val mapped = when (exch) {
                "NSI", "NSE" -> "NSE"
                "BSE" -> "BSE"
                else -> when {
                    sym.endsWith(".NS") -> "NSE"
                    sym.endsWith(".BO") -> "BSE"
                    else -> continue
                }
            }
            out.add(
                SearchHit(
                    symbol = sym,
                    name = q.optString("shortname").ifEmpty { q.optString("longname") },
                    exchange = mapped,
                    type = q.optString("quoteType", ""),
                )
            )
        }
        return out
    }

    /** Parse one EODHD real-time (delayed) quote object. `close` is the latest
     *  delayed price; `previousClose` is yesterday's close. The requested
     *  Yahoo-style symbol is kept as the resolved symbol so the web cache keys
     *  stay in one form per holding. */
    fun parseEodhd(json: JSONObject, requestedSymbol: String): Quote? {
        if (!json.has("close")) return null
        val close = json.optDouble("close")
        if (!(close > 0)) return null
        val price = Math.round(close * 100)
        val prev = if (json.has("previousClose") && json.optDouble("previousClose") > 0) Math.round(json.optDouble("previousClose") * 100) else null
        val ts = if (json.has("timestamp")) json.optLong("timestamp") else 0L
        val points = if (ts > 0) listOf(Quote.Point(ts, price)) else emptyList()
        val up = requestedSymbol.trim().uppercase()
        val ex = if (up.endsWith(".BO") || up.endsWith(".BSE")) "BSE" else "NSE"
        return Quote(
            price = price,
            prevClose = prev,
            marketTime = if (ts > 0) ts else null,
            exchange = ex,
            name = json.optString("name").ifEmpty { null },
            points = points,
            symbol = up,
            source = "eodhd",
        )
    }

}

/** Yahoo-style symbol -> EODHD tickers (pure, unit-testable). EODHD spells the
 *  Indian exchanges ".NSE"/".BSE"; the other exchange is tried second, mirroring
 *  the Yahoo suffix fallback. Base symbols (including "&" and "-") are preserved
 *  and URL-encoded by the caller. */
object EodhdSymbols {
    fun tickers(yahooSymbol: String): List<String> {
        val s = yahooSymbol.trim().uppercase()
        if (s.isEmpty()) return emptyList()
        val base = s.replace(Regex("\\.(NS|BO|NSI|NSE|BSE)$"), "")
        if (base.isEmpty()) return emptyList()
        if (base.all { it.isDigit() }) return listOf("$base.BSE") // BSE scrip code: BSE only
        val primary = if (s.endsWith(".BO") || s.endsWith(".BSE")) "BSE" else "NSE"
        val other = if (primary == "NSE") "BSE" else "NSE"
        return listOf("$base.$primary", "$base.$other")
    }
}

/** Exchange-suffix fallbacks, pure and unit-testable. */
object YahooSymbols {
    /** Legacy spellings from the old "&"->"AND" / "-"-stripping conversion -> the exchange's real ticker. */
    val ALIASES = mapOf("MANDM" to "M&M", "MANDMFIN" to "M&MFIN", "JANDKBANK" to "J&KBANK", "BAJAJAUTO" to "BAJAJ-AUTO")

    /** "&" and "-" are kept (M&M, BAJAJ-AUTO); the caller URL-encodes them (M%26M.NS). A 6-digit BSE scrip
     *  code only exists on BSE, so it is never retried on NSE (500520.NS can only fail and waste a paced call). */
    fun candidates(symbol: String): List<String> {
        val s = symbol.trim().uppercase().replace(Regex("\\s+"), "")
        if (s.isEmpty()) return emptyList()
        val suffix = when {
            s.endsWith(".BO") -> ".BO"
            s.endsWith(".NS") -> ".NS"
            else -> ""
        }
        val raw = if (suffix.isEmpty()) s else s.dropLast(3)
        if (raw.isEmpty()) return emptyList()
        val base = ALIASES[raw] ?: raw
        if (base.all { it.isDigit() }) return listOf("$base.BO")
        return when (suffix) {
            ".BO" -> listOf("$base.BO", "$base.NS")
            else -> listOf("$base.NS", "$base.BO")
        }
    }
}

/** Thrown by a provider parser when the answer is an explicit error (bad token, plan limit). */
class ProviderError(val kind: Kind, msg: String) : Exception(msg) {
    enum class Kind { AUTH, BAD_RESPONSE, NO_KEY }
}

/**
 * Upstox Developer API v3 (ported from the v5 native layer, commit e27356b). Real-time last traded price
 * from NSE/BSE with the user's free read-only Analytics Token. Instrument keys are ISIN based
 * (NSE_EQ|INE002A01018), so only holdings that carry an ISIN can use Upstox; the rest fall through.
 * Docs: https://upstox.com/developer/api-documentation/ltp-v3
 */
object UpstoxApi {
    const val MAX_BATCH = 500
    private val ISIN = Regex("^IN[A-Z0-9]{10}$")

    fun validIsin(isin: String?): Boolean = isin != null && ISIN.matches(isin.trim().uppercase())

    /** Yahoo-style symbol + ISIN -> Upstox instrument key; BSE for .BO symbols, NSE otherwise. */
    fun keyFor(yahooSymbol: String, isin: String?): String? {
        if (!validIsin(isin)) return null
        val ex = if (yahooSymbol.trim().uppercase().endsWith(".BO")) "BSE" else "NSE"
        return "${ex}_EQ|${isin!!.trim().uppercase()}"
    }

    fun ltpUrl(keys: Collection<String>): String =
        "https://api.upstox.com/v3/market-quote/ltp?instrument_key=" + java.net.URLEncoder.encode(keys.joinToString(","), "UTF-8")

    /** Parse an LTP answer into quotes keyed by the requested Yahoo-style symbol. symbolsByKey maps
     *  instrument key -> symbol. Throws ProviderError on an error answer (invalid/expired token). */
    fun parseLtp(body: String, symbolsByKey: Map<String, String>): Map<String, Quote> {
        val o = try { JSONObject(body) } catch (e: Exception) { throw ProviderError(ProviderError.Kind.BAD_RESPONSE, "Unexpected Upstox response") }
        if (o.optString("status") == "error") {
            val e = o.optJSONArray("errors")?.optJSONObject(0)
            val code = e?.optString("errorCode").orEmpty()
            throw if (code == "UDAPI100050" || code.contains("token", true)) ProviderError(ProviderError.Kind.AUTH, "Upstox token is invalid or expired")
            else ProviderError(ProviderError.Kind.BAD_RESPONSE, "Upstox: " + (e?.optString("message") ?: "error"))
        }
        val data = o.optJSONObject("data") ?: return emptyMap()
        val out = LinkedHashMap<String, Quote>()
        val it = data.keys()
        while (it.hasNext()) {
            val v = data.optJSONObject(it.next()) ?: continue
            val tok = v.optString("instrument_token")
            val sym = symbolsByKey[tok] ?: symbolsByKey.entries.firstOrNull { e -> e.key.equals(tok, true) }?.value ?: continue
            val p = v.optDouble("last_price", Double.NaN)
            if (!(p > 0)) continue
            val cp = v.optDouble("cp", Double.NaN).takeIf { it > 0 }
            out[sym] = Quote(
                price = Math.round(p * 100),
                prevClose = cp?.let { Math.round(it * 100) },
                marketTime = null,
                exchange = tok.substringBefore("_").ifEmpty { null },
                name = null,
                points = emptyList(),
                symbol = sym.trim().uppercase(),
                source = "upstox",
            )
        }
        return out
    }
}

/**
 * Provider order for one symbol (pure): Upstox (live, needs token + ISIN) -> EODHD (delayed, needs key) ->
 * Yahoo (unofficial, delayed, keyless). The web layer adds the last two rungs: cached price with its age,
 * then the user's manual value.
 */
object ProviderOrder {
    fun forSymbol(hasUpstox: Boolean, hasEodhd: Boolean, isin: String?): List<String> = buildList {
        if (hasUpstox && UpstoxApi.validIsin(isin)) add("upstox")
        if (hasEodhd) add("eodhd")
        add("yahoo")
    }
    fun kind(source: String): String = if (source == "upstox") "live" else "delayed"
}
