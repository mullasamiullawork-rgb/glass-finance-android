# Regenerates web/src/bse-codes.js (BSE scrip code -> trading symbol) from the public Upstox instrument master.
import gzip, json, re, urllib.request, datetime, io
raw = urllib.request.urlopen("https://assets.upstox.com/market-quote/instruments/exchange/BSE.json.gz").read()
d = json.load(gzip.open(io.BytesIO(raw)))
m = {x["exchange_token"]: x["trading_symbol"] for x in d if x.get("segment") == "BSE_EQ" and re.fullmatch(r"5\d{5}", x["exchange_token"]) and x["trading_symbol"] and not x["trading_symbol"].isdigit()}
body = json.dumps(dict(sorted(m.items())), separators=(",", ":"))
open("web/src/bse-codes.js", "w").write("/* Generated from the Upstox BSE instrument master (assets.upstox.com/market-quote/instruments/exchange/BSE.json.gz,\n   BSE_EQ segment, exchange_token 5xxxxx -> trading_symbol), %d scrips, fetched %s.\n   Lets a holding saved with a 6-digit BSE scrip code (e.g. 500520) price as its ticker (M&M.BO).\n   Regenerate with scripts/gen-bse-codes.py. */\n(function () {\n  const GF = window.GF;\n  GF.BSE_CODES = %s;\n})();\n" % (len(m), datetime.date.today().isoformat(), body))
