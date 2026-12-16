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
}
