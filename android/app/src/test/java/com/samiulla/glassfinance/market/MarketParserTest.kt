package com.samiulla.glassfinance.market

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** Same fixture as the web tests (tests/web/v5.test.mjs) — both layers must agree. */
class MarketParserTest {
    private val fixture = """
        {"chart":{"result":[{
          "meta":{"symbol":"RELIANCE.NS","regularMarketPrice":2500.5,"chartPreviousClose":2400.0,
            "regularMarketTime":1767513000,"exchangeName":"NSI","longName":"Reliance Industries"},
          "timestamp":[1767512700,1767512880,1767512940],
          "indicators":{"quote":[{"close":[2498.1,null,2500.5]}]}
        }]}}
    """.trimIndent()

    @Test fun parsesPricePrevCloseAndPoints() {
        val q = MarketParser.parseChart(JSONObject(fixture))
        assertNotNull(q)
        assertEquals(250050L, q!!.price)
        assertEquals(240000L, q.prevClose)
        assertEquals(2, q.points.size) // null close skipped
        assertEquals(1767512940L, q.points[1].t)
        assertEquals(250050L, q.points[1].c)
        assertEquals("NSI", q.exchange)
        assertEquals("Reliance Industries", q.name)
    }

    @Test fun previousCloseWinsOverChartPreviousClose() {
        // Real Yahoo 5d shape: previousClose is yesterday, chartPreviousClose is older.
        val json = JSONObject("""
            {"chart":{"result":[{
              "meta":{"symbol":"BSE.NS","regularMarketPrice":4038.0,"previousClose":4060.0,
                "chartPreviousClose":4039.0,"regularMarketTime":1767513000,"exchangeName":"BOM","longName":"BSE Ltd"},
              "timestamp":[1767512940],
              "indicators":{"quote":[{"close":[4038.0]}]}
            }]}}
        """.trimIndent())
        val q = MarketParser.parseChart(json)
        assertNotNull(q)
        assertEquals(403800L, q!!.price)
        assertEquals(406000L, q.prevClose) // not 403900 (chartPreviousClose)
        assertEquals("BSE.NS", q.symbol)
    }

    @Test fun zeroOrNullRegularMarketPriceFallsBackToLastPoint() {
        // A present-but-zero (or JSON-null) regularMarketPrice must never become a ₹0 quote.
        val zero = JSONObject("""{"chart":{"result":[{"meta":{"symbol":"X.NS","regularMarketPrice":0,"previousClose":100.0},"timestamp":[1767512700,1767512760],"indicators":{"quote":[{"close":[99.0,101.0]}]}}]}}""")
        val q = MarketParser.parseChart(zero)
        assertNotNull(q); assertEquals(10100L, q!!.price)
        val nul = JSONObject("""{"chart":{"result":[{"meta":{"symbol":"X.NS","regularMarketPrice":null,"previousClose":100.0},"timestamp":[1767512700,1767512760],"indicators":{"quote":[{"close":[99.0,101.0]}]}}]}}""")
        assertEquals(10100L, MarketParser.parseChart(nul)!!.price)
        val none = JSONObject("""{"chart":{"result":[{"meta":{"symbol":"X.NS","regularMarketPrice":0},"timestamp":[],"indicators":{"quote":[{"close":[]}]}}]}}""")
        assertNull(MarketParser.parseChart(none))
    }

    @Test fun zeroPreviousCloseFallsBackToChartPreviousCloseOrNull() {
        val zero = JSONObject("""{"chart":{"result":[{"meta":{"symbol":"X.NS","regularMarketPrice":110.0,"previousClose":0,"chartPreviousClose":100.0},"timestamp":[1767512700],"indicators":{"quote":[{"close":[110.0]}]}}]}}""")
        val q = MarketParser.parseChart(zero)
        assertNotNull(q); assertEquals(10000L, q!!.prevClose)
        val nul = JSONObject("""{"chart":{"result":[{"meta":{"symbol":"X.NS","regularMarketPrice":110.0,"previousClose":null},"timestamp":[1767512700],"indicators":{"quote":[{"close":[110.0]}]}}]}}""")
        assertNull(MarketParser.parseChart(nul)!!.prevClose)
    }

    @Test fun rejectsErrorResponses() {
        assertNull(MarketParser.parseChart(JSONObject("""{"chart":{"result":null,"error":"Not Found"}}""")))
        assertNull(MarketParser.parseChart(JSONObject("""{"chart":{"result":[]}}""")))
        assertNull(MarketParser.parseChart(JSONObject("""{}""")))
    }

    @Test fun searchParsesAndMapsExchanges() {
        val json = JSONObject("""{"quotes":[
            {"symbol":"RELIANCE.NS","shortname":"Reliance Industries","exchange":"NSI","quoteType":"EQUITY"},
            {"symbol":"TCS.BO","shortname":"Tata Consultancy","exchange":"BSE","quoteType":"EQUITY"},
            {"symbol":"","shortname":"bad"}]}""")
        val hits = MarketParser.parseSearch(json)
        assertEquals(2, hits.size)
        assertEquals("NSE", hits[0].exchange)
        assertEquals("BSE", hits[1].exchange)
    }

    @Test fun searchSkipsForeignListings() {
        val json = JSONObject("""{"quotes":[
            {"symbol":"RS","shortname":"Reliance Inc","exchange":"NYQ","quoteType":"EQUITY"},
            {"symbol":"BSE.NS","shortname":"BSE Limited","exchange":"NSI","quoteType":"EQUITY"},
            {"symbol":"TCS.BO","shortname":"Tata Consultancy","exchange":"BOM","quoteType":"EQUITY"}]}""")
        val hits = MarketParser.parseSearch(json)
        assertEquals(2, hits.size) // foreign RS skipped; TCS.BO kept via suffix
        assertEquals("NSE", hits[0].exchange)
        assertEquals("BSE", hits[1].exchange)
    }

    @Test fun exchangeFallbackCandidates() {
        assertEquals(listOf("BSE.BO", "BSE.NS"), YahooSymbols.candidates("BSE.BO"))
        assertEquals(listOf("RELIANCE.NS", "RELIANCE.BO"), YahooSymbols.candidates("reliance.ns"))
        assertEquals(listOf("TCS.NS", "TCS.BO"), YahooSymbols.candidates("TCS"))
        assertEquals(emptyList<String>(), YahooSymbols.candidates("  "))
    }

    @Test fun eodhdParsesDelayedQuote() {
        val json = JSONObject("""{"code":"M&M.NSE","timestamp":1767513000,"close":3120.45,"previousClose":3105.10,"change":15.35}""")
        val q = MarketParser.parseEodhd(json, "M&M.NS")
        assertNotNull(q)
        assertEquals(312045L, q!!.price)
        assertEquals(310510L, q.prevClose)
        assertEquals("M&M.NS", q.symbol)
        assertEquals("eodhd", q.source)
        assertEquals("NSE", q.exchange)
        assertEquals(1767513000L, q.marketTime)
        assertEquals(1, q.points.size)
        assertEquals(312045L, q.points[0].c)
    }

    @Test fun eodhdRejectsMissingClose() {
        assertNull(MarketParser.parseEodhd(JSONObject("""{"code":"X.NSE"}"""), "X.NS"))
        assertNull(MarketParser.parseEodhd(JSONObject("""{"code":"X.NSE","close":0}"""), "X.NS"))
    }

    @Test fun eodhdTickersMapExchangesAndPreserveBase() {
        assertEquals(listOf("M&M.NSE", "M&M.BSE"), EodhdSymbols.tickers("M&M.NS"))
        assertEquals(listOf("M&M.BSE", "M&M.NSE"), EodhdSymbols.tickers("m&m.bo"))
        assertEquals(listOf("BAJAJ-AUTO.NSE", "BAJAJ-AUTO.BSE"), EodhdSymbols.tickers("BAJAJ-AUTO.NS"))
        assertEquals(listOf("RELIANCE.NSE", "RELIANCE.BSE"), EodhdSymbols.tickers("RELIANCE"))
        assertEquals(emptyList<String>(), EodhdSymbols.tickers("  "))
    }

    @Test fun yahooCandidatesPreserveAmpersand() {
        assertEquals(listOf("M&M.NS", "M&M.BO"), YahooSymbols.candidates("M&M.NS"))
        assertEquals(listOf("M&M.BO", "M&M.NS"), YahooSymbols.candidates("M&M.BO"))
    }

    @Test fun yahooCandidatesMapLegacyAliasesAndKeepHyphen() {
        assertEquals(listOf("M&M.NS", "M&M.BO"), YahooSymbols.candidates("MANDM.NS"))
        assertEquals(listOf("J&KBANK.NS", "J&KBANK.BO"), YahooSymbols.candidates("JANDKBANK.NS"))
        assertEquals(listOf("BAJAJ-AUTO.BO", "BAJAJ-AUTO.NS"), YahooSymbols.candidates("BAJAJAUTO.BO"))
        assertEquals(listOf("BAJAJ-AUTO.NS", "BAJAJ-AUTO.BO"), YahooSymbols.candidates("bajaj-auto"))
    }

    @Test fun bseScripCodeIsNeverRetriedOnNse() {
        assertEquals(listOf("500520.BO"), YahooSymbols.candidates("500520.BO"))
        assertEquals(listOf("500520.BO"), YahooSymbols.candidates("500520.NS"))
        assertEquals(listOf("500520.BO"), YahooSymbols.candidates("500520"))
        assertEquals(listOf("500520.BSE"), EodhdSymbols.tickers("500520.BO"))
    }


    // ---- v8.2: Upstox (ported from e27356b fixtures) + provider order ----
    private val upstoxLtp = """
        {"status":"success","data":{
          "NSE_EQ:RELIANCE":{"last_price":1341.2,"instrument_token":"NSE_EQ|INE002A01018","ltq":12,"volume":4821733,"cp":1334.9},
          "NSE_EQ:INFY":{"last_price":1612.55,"instrument_token":"NSE_EQ|INE009A01021","ltq":3,"volume":2011342,"cp":1630.0}}}
    """.trimIndent()

    @Test fun upstoxKeyNeedsValidIsinAndPicksExchange() {
        assertEquals("NSE_EQ|INE002A01018", UpstoxApi.keyFor("RELIANCE.NS", "ine002a01018"))
        assertEquals("BSE_EQ|INE002A01018", UpstoxApi.keyFor("RELIANCE.BO", "INE002A01018"))
        assertNull(UpstoxApi.keyFor("RELIANCE.NS", null))
        assertNull(UpstoxApi.keyFor("RELIANCE.NS", "US0378331005"))
        assertNull(UpstoxApi.keyFor("RELIANCE.NS", "INE002"))
    }

    @Test fun upstoxLtpParsesToPaiseKeyedBySymbol() {
        val m = UpstoxApi.parseLtp(upstoxLtp, mapOf("NSE_EQ|INE002A01018" to "RELIANCE.NS", "NSE_EQ|INE009A01021" to "INFY.NS"))
        assertEquals(2, m.size)
        val r = m["RELIANCE.NS"]!!
        assertEquals(134120L, r.price)
        assertEquals(133490L, r.prevClose)
        assertEquals("upstox", r.source)
        assertEquals("RELIANCE.NS", r.symbol)
        assertEquals(161255L, m["INFY.NS"]!!.price)
    }

    @Test fun upstoxLtpIgnoresUnrequestedKeys() {
        val m = UpstoxApi.parseLtp(upstoxLtp, mapOf("NSE_EQ|INE002A01018" to "RELIANCE.NS"))
        assertEquals(setOf("RELIANCE.NS"), m.keys)
    }

    @Test fun upstoxInvalidTokenIsAuthError() {
        val body = """{"status":"error","errors":[{"errorCode":"UDAPI100050","message":"Invalid token used to access API"}]}"""
        try { UpstoxApi.parseLtp(body, emptyMap()); org.junit.Assert.fail("expected ProviderError") }
        catch (e: ProviderError) { assertEquals(ProviderError.Kind.AUTH, e.kind) }
    }

    @Test fun upstoxGarbageIsBadResponse() {
        try { UpstoxApi.parseLtp("<html>", emptyMap()); org.junit.Assert.fail("expected ProviderError") }
        catch (e: ProviderError) { assertEquals(ProviderError.Kind.BAD_RESPONSE, e.kind) }
    }

    @Test fun upstoxLtpUrlEncodesKeys() {
        assertEquals("https://api.upstox.com/v3/market-quote/ltp?instrument_key=NSE_EQ%7CINE002A01018%2CNSE_EQ%7CINE009A01021",
            UpstoxApi.ltpUrl(listOf("NSE_EQ|INE002A01018", "NSE_EQ|INE009A01021")))
    }

    @Test fun providerOrderKeyedThenYahoo() {
        assertEquals(listOf("upstox", "eodhd", "yahoo"), ProviderOrder.forSymbol(true, true, "INE002A01018"))
        assertEquals(listOf("eodhd", "yahoo"), ProviderOrder.forSymbol(true, true, null))
        assertEquals(listOf("upstox", "yahoo"), ProviderOrder.forSymbol(true, false, "INE002A01018"))
        assertEquals(listOf("yahoo"), ProviderOrder.forSymbol(false, false, "INE002A01018"))
        assertEquals("live", ProviderOrder.kind("upstox"))
        assertEquals("delayed", ProviderOrder.kind("yahoo"))
        assertEquals("delayed", ProviderOrder.kind("eodhd"))
    }
}
