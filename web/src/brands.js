/* Finance Tracker — authentic bank & stock brand logos.
   Manifests below map bank names / stock tickers to bundled PNG files under
   assets/banks/ and assets/stocks/ (sourced from Wikimedia Commons; see README).
   Display-only: stored bankName/symbol values are never mutated. */
(function () {
  const GF = window.GF || (window.GF = {});
  GF.BANK_BRANDS = {"sbi": {"name": "State Bank of India", "file": "sbi.png", "aliases": ["SBI"]}, "pnb": {"name": "Punjab National Bank", "file": "pnb.png", "aliases": ["PNB"]}, "bob": {"name": "Bank of Baroda", "file": "bob.png", "aliases": ["BoB", "Baroda"]}, "canara": {"name": "Canara Bank", "file": "canara.png", "aliases": ["Canara"]}, "unionbank": {"name": "Union Bank of India", "file": "unionbank.png", "aliases": ["Union Bank", "UBI"]}, "indianbank": {"name": "Indian Bank", "file": "indianbank.png", "aliases": ["Indian Bank Ltd"]}, "iob": {"name": "Indian Overseas Bank", "file": "iob.png", "aliases": ["IOB"]}, "uco": {"name": "UCO Bank", "file": "uco.png", "aliases": ["UCO"]}, "psb": {"name": "Punjab and Sindh Bank", "file": "psb.png", "aliases": ["Punjab & Sind Bank", "Punjab Sind Bank", "PSB"]}, "hdfc": {"name": "HDFC Bank", "file": "hdfc.png", "aliases": ["HDFC", "HDFC Bank Ltd"]}, "icici": {"name": "ICICI Bank", "file": "icici.png", "aliases": ["ICICI"]}, "axis": {"name": "Axis Bank", "file": "axis.png", "aliases": ["Axis"]}, "indusind": {"name": "IndusInd Bank", "file": "indusind.png", "aliases": ["IndusInd"]}, "yes": {"name": "YES BANK", "file": "yes.png", "aliases": ["Yes Bank", "YES"]}, "idfcfirst": {"name": "IDFC FIRST Bank", "file": "idfcfirst.png", "aliases": ["IDFC First", "IDFC"]}, "bandhan": {"name": "Bandhan Bank", "file": "bandhan.png", "aliases": ["Bandhan"]}, "federal": {"name": "Federal Bank", "file": "federal.png", "aliases": ["Federal"]}, "rbl": {"name": "RBL Bank", "file": "rbl.png", "aliases": ["RBL"]}, "kvb": {"name": "Karur Vysya Bank", "file": "kvb.png", "aliases": ["KVB"]}, "csb": {"name": "CSB Bank", "file": "csb.png", "aliases": ["CSB"]}, "karnataka": {"name": "Karnataka Bank", "file": "karnataka.png", "aliases": ["Karnataka"]}, "tmb": {"name": "Tamilnad Mercantile Bank", "file": "tmb.png", "aliases": ["Tamilnad Mercantile Bank Ltd", "TMB"]}, "equitas": {"name": "Equitas Small Finance Bank", "file": "equitas.png", "aliases": ["Equitas SFB", "Equitas Bank"]}, "ujjivan": {"name": "Ujjivan Small Finance Bank", "file": "ujjivan.png", "aliases": ["Ujjivan SFB"]}, "esaf": {"name": "ESAF Small Finance Bank", "file": "esaf.png", "aliases": ["ESAF SFB", "ESAF Bank"]}, "paytm": {"name": "Paytm", "file": "paytm.png", "aliases": ["Paytm Payments Bank", "Paytm Bank"]}, "airtelpb": {"name": "Airtel Payments Bank", "file": "airtelpb.png", "aliases": ["Airtel Bank", "Airtel"]}, "jiopb": {"name": "Jio Payments Bank", "file": "jiopb.png", "aliases": ["Jio Bank", "Jio"]}, "phonepe": {"name": "PhonePe", "file": "phonepe.png", "aliases": ["PhonePe Wallet"]}, "gpay": {"name": "Google Pay", "file": "gpay.png", "aliases": ["GPay", "Google Pay UPI"]}, "bhim": {"name": "BHIM", "file": "bhim.png", "aliases": ["BHIM UPI"]}, "fampay": {"name": "FamPay", "file": "fampay.png", "aliases": ["FamApp"]}, "citi": {"name": "Citibank", "file": "citi.png", "aliases": ["Citi Bank", "Citi"]}, "hsbc": {"name": "HSBC", "file": "hsbc.png", "aliases": ["HSBC Bank"]}, "scb": {"name": "Standard Chartered", "file": "scb.png", "aliases": ["Standard Chartered Bank"]}, "apgb": {"name": "Andhra Pradesh Grameena Bank", "file": "apgb.png", "aliases": ["Andhra Pradesh Grammena Bank", "Andhra Pradesh Grameen Bank", "AP Grameena Bank", "AP Grameen Bank", "APGB"]}};
  GF.STOCK_BRANDS = {"ADANIENT": {"name": "Adani Enterprises","file": "ADANIENT.png"},"ADANIPORTS": {"name": "Adani Ports","file": "ADANIPORTS.png","aliases": ["Adani Ports and Special Economic Zone"]},"ASIANPAINT": {"name": "Asian Paints","file": "ASIANPAINT.png","aliases": ["Asian Paints Limited"]},"AXISBANK": {"name": "Axis Bank","file": "AXISBANK.png","aliases": ["Axis Bank"]},"BAJAJ-AUTO": {"name": "Bajaj Auto","file": "BAJAJ-AUTO.png","aliases": ["Bajaj Auto Limited"]},"BAJFINANCE": {"name": "Bajaj Finance","file": "BAJFINANCE.png","aliases": ["Bajaj Finance Limited"]},"BAJAJFINSV": {"name": "Bajaj Finserv","file": "BAJAJFINSV.png","aliases": ["Bajaj Finserv Limited"]},"BEL": {"name": "Bharat Electronics","file": "BEL.png","aliases": ["Bharat Electronics Limited"]},"BHARTIARTL": {"name": "Bharti Airtel","file": "BHARTIARTL.png","aliases": ["Airtel"]},"BSE": {"name": "BSE","file": "BSE.png","aliases": ["BSE Limited","Bombay Stock Exchange"]},"BOSCHLTD": {"name": "Bosch Limited","file": "BOSCHLTD.png","aliases": ["Bosch Ltd","Bosch"],"aliasTickers": ["BOSCH"]},"CIPLA": {"name": "Cipla","file": "CIPLA.png","aliases": ["Cipla Limited"]},"DRREDDY": {"name": "Dr Reddy's Laboratories","file": "DRREDDY.png","aliases": ["Dr. Reddy's Laboratories","Dr Reddys Laboratories"]},"HCLTECH": {"name": "HCLTech","file": "HCLTECH.png","aliases": ["HCL Technologies"]},"HDFCBANK": {"name": "HDFC Bank","file": "HDFCBANK.png","aliases": ["HDFC Bank"]},"HDFCLIFE": {"name": "HDFC Life","file": "HDFCLIFE.png","aliases": ["HDFC Life Insurance"]},"HINDUNILVR": {"name": "Hindustan Unilever","file": "HINDUNILVR.png","aliases": ["Hindustan Unilever Limited"]},"ICICIBANK": {"name": "ICICI Bank","file": "ICICIBANK.png","aliases": ["ICICI Bank"]},"INDIGO": {"name": "IndiGo","file": "INDIGO.png","aliases": ["IndiGo Airlines","InterGlobe Aviation"]},"INFY": {"name": "Infosys","file": "INFY.png"},"ITC": {"name": "ITC","file": "ITC.png","aliases": ["ITC Limited"]},"JSWSTEEL": {"name": "JSW Steel","file": "JSWSTEEL.png","aliases": ["JSW Steel Limited"]},"LT": {"name": "Larsen & Toubro","file": "LT.png","aliases": ["Larsen & Toubro","Larsen and Toubro"]},"MARUTI": {"name": "Maruti Suzuki","file": "MARUTI.png","aliases": ["Maruti Suzuki India"]},"MAXHEALTH": {"name": "Max Healthcare","file": "MAXHEALTH.png","aliases": ["Max Healthcare Institute"]},"NTPC": {"name": "NTPC","file": "NTPC.png","aliases": ["NTPC Limited"]},"ONGC": {"name": "ONGC","file": "ONGC.png","aliases": ["ONGC Limited","Oil and Natural Gas Corporation"]},"SBILIFE": {"name": "SBI Life Insurance","file": "SBILIFE.png","aliases": ["SBI Life Insurance"]},"SBIN": {"name": "State Bank of India","file": "SBIN.png","aliases": ["State Bank of India"]},"SUNPHARMA": {"name": "Sun Pharma","file": "SUNPHARMA.png","aliases": ["Sun Pharmaceutical Industries"]},"TCS": {"name": "Tata Consultancy Services","file": "TCS.png","aliases": ["Tata Consultancy Services Limited"]},"TMPV": {"name": "Tata Motors Passenger Vehicles","file": "TMPV.png","aliases": ["Tata Motors Passenger Vehicles Limited"],"aliasTickers": ["TATAMOTORSPV"]},"TATASTEEL": {"name": "Tata Steel","file": "TATASTEEL.png","aliases": ["Tata Steel Limited"]},"TECHM": {"name": "Tech Mahindra","file": "TECHM.png","aliases": ["Tech Mahindra Limited"]},"TITAN": {"name": "Titan Company","file": "TITAN.png","aliases": ["Titan Company Limited"]},"ADANIENSOL": {"name": "Adani Energy Solutions","file": "ADANIENSOL.png","aliases": ["Adani Energy Solutions Limited"]},"ADANIGREEN": {"name": "Adani Green Energy","file": "ADANIGREEN.png","aliases": ["Adani Green Energy","Adani Green Energy Limited"]},"ADANIPOWER": {"name": "Adani Power","file": "ADANIPOWER.png","aliases": ["Adani Power Limited"]},"BANKBARODA": {"name": "Bank of Baroda","file": "BANKBARODA.png","aliases": ["Bank of Baroda"]},"BPCL": {"name": "Bharat Petroleum","file": "BPCL.png","aliases": ["Bharat Petroleum Corporation"]},"CANBK": {"name": "Canara Bank","file": "CANBK.png","aliases": ["Canara Bank"]},"CGPOWER": {"name": "CG Power","file": "CGPOWER.png","aliases": ["CG Power and Industrial Solutions"]},"CUMMINSIND": {"name": "Cummins India","file": "CUMMINSIND.png"},"DMART": {"name": "DMart","file": "DMART.png","aliases": ["Avenue Supermarts"]},"GAIL": {"name": "GAIL","file": "GAIL.png","aliases": ["GAIL (India)"]},"GODREJCP": {"name": "Godrej Consumer Products","file": "GODREJCP.png","aliases": ["Godrej Consumer Products Limited"]},"HAL": {"name": "Hindustan Aeronautics","file": "HAL.png","aliases": ["Hindustan Aeronautics Limited"]},"HINDZINC": {"name": "Hindustan Zinc","file": "HINDZINC.png","aliases": ["Hindustan Zinc Limited"]},"HYUNDAI": {"name": "Hyundai Motor India","file": "HYUNDAI.png","aliases": ["Hyundai Motor India Limited"]},"IOC": {"name": "Indian Oil Corporation","file": "IOC.png","aliases": ["Indian Oil Corporation","Indian Oil"]},"JINDALSTEL": {"name": "Jindal Steel","file": "JINDALSTEL.png","aliases": ["Jindal Steel & Power","Jindal Steel Limited"]},"LTM": {"name": "LTIMindtree","file": "LTM.png","aliases": ["LTIMindtree Limited"],"aliasTickers": ["LTI","LTIM"]},"MUTHOOTFIN": {"name": "Muthoot Finance","file": "MUTHOOTFIN.png","aliases": ["Muthoot Finance Limited"]},"PIDILITIND": {"name": "Pidilite Industries","file": "PIDILITIND.png","aliases": ["Pidilite Industries Limited"]},"PFC": {"name": "Power Finance Corporation","file": "PFC.png","aliases": ["Power Finance Corporation Limited"]},"PNB": {"name": "Punjab National Bank","file": "PNB.png","aliases": ["Punjab National Bank"]},"RECLTD": {"name": "REC Limited","file": "RECLTD.png","aliases": ["REC Limited"]},"SIEMENS": {"name": "Siemens","file": "SIEMENS.png","aliases": ["Siemens Limited"]},"ENRIN": {"name": "Siemens Energy","file": "ENRIN.png","aliases": ["Siemens Energy India"]},"TATACAP": {"name": "Tata Capital","file": "TATACAP.png","aliases": ["Tata Capital Limited"]},"TMCV": {"name": "Tata Motors","file": "TMCV.png","aliases": ["Tata Motors Commercial Vehicles"],"aliasTickers": ["TATAMOTORS"]},"TORNTPHARM": {"name": "Torrent Pharmaceuticals","file": "TORNTPHARM.png","aliases": ["Torrent Pharmaceuticals Limited"]},"UNIONBANK": {"name": "Union Bank of India","file": "UNIONBANK.png","aliases": ["Union Bank of India"]},"ZYDUSLIFE": {"name": "Zydus Lifesciences","file": "ZYDUSLIFE.png","aliases": ["Zydus Lifesciences Limited","Zydus"]},"NSE": {"name": "National Stock Exchange of India","file": "NSE.png","aliases": ["National Stock Exchange"]},"IDEA": {"name": "Vodafone Idea","file": "IDEA.png","aliases": ["Vodafone Idea Limited"]},"RELIANCE": {"name": "Reliance Industries","file": "RELIANCE.png","aliases": ["Reliance Industries Limited"]},"COALINDIA": {"name": "Coal India","file": "COALINDIA.png","aliases": ["Coal India Limited"]},"HINDALCO": {"name": "Hindalco Industries","file": "HINDALCO.png","aliases": ["Hindalco Industries Limited"]},"GRASIM": {"name": "Grasim Industries","file": "GRASIM.png","aliases": ["Grasim Industries Limited"]},"ULTRACEMCO": {"name": "UltraTech Cement","file": "ULTRACEMCO.png","aliases": ["UltraTech Cement Limited"]},"BRITANNIA": {"name": "Britannia Industries","file": "BRITANNIA.png","aliases": ["Britannia Industries Limited"]},"APOLLOHOSP": {"name": "Apollo Hospitals","file": "APOLLOHOSP.png","aliases": ["Apollo Hospitals Enterprise"]},"HEROMOTOCO": {"name": "Hero MotoCorp","file": "HEROMOTOCO.png","aliases": ["Hero MotoCorp Limited"]},"INDUSINDBK": {"name": "IndusInd Bank","file": "INDUSINDBK.png","aliases": ["IndusInd Bank"]},"IDFCFIRST": {"name": "IDFC First Bank","file": "IDFCFIRST.png","aliases": ["IDFC First Bank"]},"POWERGRID": {"name": "Power Grid Corporation of India","file": "POWERGRID.png","aliases": ["Power Grid Corporation","Powergrid"]},"NESTLEIND": {"name": "Nestle India","file": "NESTLEIND.png","aliases": ["Nestlé India","Nestle India Limited"]},"M&M": {"name": "Mahindra & Mahindra","file": "MANDM.png","aliases": ["Mahindra and Mahindra"],"aliasTickers": ["MM"]},"TATAPOWER": {"name": "Tata Power","file": "TATAPOWER.png","aliases": ["Tata Power Company"]},"TATACONSUM": {"name": "Tata Consumer Products","file": "TATACONSUM.png","aliases": ["Tata Consumer Products Limited"]},"TRENT": {"name": "Trent","file": "TRENT.png","aliases": ["Trent Limited"]},"ETERNAL": {"name": "Eternal","file": "ETERNAL.png","aliases": ["Zomato","Eternal Limited"],"aliasTickers": ["ZOMATO"]},"ABB": {"name": "ABB India","file": "ABB.png","aliases": ["ABB India Limited","ABB"]},"JIOFIN": {"name": "Jio Financial Services","file": "JIOFIN.png","aliases": ["Jio Financial","Jio Financial Services Limited","Jio Platforms","Jio Platforms Limited"],"aliasTickers": ["JIOPLATFORM","JIOPLATFORMS"]},"DLF": {"name": "DLF","file": "DLF.png","aliases": ["DLF Limited"]},"POLYCAB": {"name": "Polycab India","file": "POLYCAB.png","aliases": ["Polycab India Limited","Polycab"]},"PAYTM": {"name": "Paytm","file": "PAYTM.png","aliases": ["One 97 Communications","Paytm (One 97)"]},"GROWW": {"name": "Groww (Billionbrains Garage Ventures)","file": "GROWW.png","aliases": ["Groww","Billionbrains Garage Ventures","Billionbrains Garage Ventures Limited"]}};

  const SUFFIX = new Set(["bank", "bancorp", "limited", "ltd", "plc", "inc", "corp", "corporation", "private", "pvt", "company", "the"]);
  const normTokens = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const stripSuffix = (toks) => { const t = toks.slice(); while (t.length > 1 && SUFFIX.has(t[t.length - 1])) t.pop(); return t; };
  const containsSeq = (hay, needle) => {
    if (!needle.length || needle.length > hay.length) return false;
    outer: for (let i = 0; i + needle.length <= hay.length; i++) {
      for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
      return true;
    }
    return false;
  };
  const initialsOf = (s) => {
    const toks = String(s || "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!toks.length) return "?";
    if (toks.length === 1) return toks[0].slice(0, 2);
    return toks[0][0] + toks[1][0];
  };

  /* ---- bank matching ---- */
  let bankIndex = null;
  const buildBankIndex = () => {
    bankIndex = [];
    for (const [id, b] of Object.entries(GF.BANK_BRANDS)) {
      const names = [b.name, ...(b.aliases || [])];
      const aliasToks = names.map((n) => stripSuffix(normTokens(n))).filter((t) => t.length);
      bankIndex.push({ id, name: b.name, file: b.file, aliasToks });
    }
    bankIndex.sort((x, y) => Math.max(...y.aliasToks.map((t) => t.length), 0) - Math.max(...x.aliasToks.map((t) => t.length), 0));
  };
  GF.bankMatch = (name) => {
    if (!name || !String(name).trim()) return null;
    if (!bankIndex) buildBankIndex();
    const stripped = stripSuffix(normTokens(name));
    if (!stripped.length) return null;
    const joined = stripped.join(" ");
    for (const b of bankIndex) for (const at of b.aliasToks) if (at.join(" ") === joined) return b;
    for (const b of bankIndex) for (const at of b.aliasToks) if (containsSeq(stripped, at)) return b;
    return null;
  };
  GF.bankForAccount = (a) => {
    if (!a) return null;
    return GF.bankMatch(a.bankName) || (a.type !== "cash" ? GF.bankMatch(a.name) : null);
  };
  GF.bankNameForAccount = (a) => {
    if (!a) return "";
    const b = GF.bankForAccount(a);
    return b ? b.name : (a.bankName || "");
  };
  GF.bankDisplayFor = (name) => { const b = GF.bankMatch(name); return b ? b.name : ""; };
    /* Card background tints derived from each bank's primary logo colour.
     Display-only; used by Home account cards. Banks without an entry fall
     back to the account colour. */
  GF.BANK_TINTS = {"sbi":"#2251A3","apgb":"#2E9E4F","pnb":"#9E1B32","bob":"#E85D1A","canara":"#274690","unionbank":"#005AAA","indianbank":"#1B6AC9","iob":"#0F6B4F","uco":"#C1272D","psb":"#7A1F2B","hdfc":"#004C8F","icici":"#A62B25","axis":"#8E2434","indusind":"#7A1F2B","yes":"#17479E","idfcfirst":"#6E1423","bandhan":"#1E8A4C","federal":"#1D5FA8","rbl":"#0E3A6E","kvb":"#9A6B12","csb":"#B02A30","karnataka":"#1F4E79","tmb":"#7A1E2B","equitas":"#8C2438","ujjivan":"#D92B2B","esaf":"#009444","paytm":"#002E6E","airtelpb":"#D71920","jiopb":"#0B2A5B","fampay":"#E86A17","citi":"#055DAA","hsbc":"#C8102E","scb":"#047A6A"};
  GF.bankTintForAccount = (a) => {
    if (!a) return "";
    const b = GF.bankForAccount(a);
    if (b && GF.BANK_TINTS[b.id]) return GF.BANK_TINTS[b.id];
    const c = String(a.color || "").trim();
    return /^#[0-9a-f]{6}$/i.test(c) ? GF.uiColor(c) : "";
  };
  GF.bankPickerNames = () => Object.values(GF.BANK_BRANDS).map((b) => b.name).sort((x, y) => x.localeCompare(y));

  /* ---- stock matching ---- */
  const normTicker = (s) => {
    let t = String(s || "").trim().toUpperCase();
    t = t.replace(/^(?:NSE|BSE|NSI)[:\-](.+)$/, "$1"); // NSE:RELIANCE / BSE-TCS prefixes
    t = t.replace(/&/g, "AND").replace(/\s+/g, "");
    t = t.replace(/-(NS|BO|NSE|BSE|NSI)$/, ".$1"); // RELIANCE-NS suffix form
    t = t.replace(/[_-]/g, ""); // BAJAJ-AUTO == BAJAJ AUTO == BAJAJAUTO
    t = t.replace(/(\.(NS|BO|NSE|BSE|NSI))+$/, "");
    t = t.replace(/\.$/, "");
    return t;
  };
  let stockIndex = null;
  const buildStockIndex = () => {
    stockIndex = new Map();
    for (const [tick, b] of Object.entries(GF.STOCK_BRANDS)) {
      const brand = { ticker: normTicker(tick), name: b.name, file: b.file, aliases: b.aliases || [] };
      stockIndex.set(brand.ticker, brand);
      for (const al of (b.aliasTickers || [])) stockIndex.set(normTicker(al), brand);
    }
  };
  GF.stockMatch = (symbol, name) => {
    if (!stockIndex) buildStockIndex();
    const tick = normTicker(symbol);
    if (tick && stockIndex.has(tick)) return stockIndex.get(tick);
    if (!name || !String(name).trim()) return null;
    const ntoks = stripSuffix(normTokens(name));
    if (!ntoks.length) return null;
    let best = null, bestLen = 0;
    for (const brand of stockIndex.values()) {
      if (best && best.ticker === brand.ticker) continue;
      const cands = [brand.name, ...brand.aliases].map((n) => stripSuffix(normTokens(n)));
      for (const ct of cands) {
        if (ct.length > bestLen && (containsSeq(ntoks, ct) || containsSeq(ct, ntoks))) { best = brand; bestLen = ct.length; }
      }
    }
    return best;
  };

  /* Well-known company-name -> ticker map for automatic logos. Used only
     when a holding was added by name without a clean ticker (name-only add,
     or a name typed into the symbol field): the resolver service is
     ticker-keyed, so without a derived ticker no logo could ever resolve.
     Display-only derivation; stored symbol/name are never mutated. Keys are
     suffix-stripped, token-normalized company names. */
  const NAME_TICKER = {
    "groww": "GROWW",
    "billionbrains garage ventures": "GROWW",
    "jio financial services": "JIOFIN",
    "jio platforms": "JIOFIN",
    "kotak mahindra bank": "KOTAKBANK",
    "eicher motors": "EICHERMOT",
    "tvs motor": "TVSMOTOR",
    "shriram finance": "SHRIRAMFIN",
    "balkrishna industries": "BALKRISIND",
    "cholamandalam investment and finance": "CHOLAFIN",
    "cholamandalam": "CHOLAFIN",
    "doms industries": "DOMS",
    "doms": "DOMS",
    "nykaa": "NYKAA",
    "zaggle prepaid ocean services": "ZAGGLE",
    "zaggle": "ZAGGLE",
  };
  GF._tickerFromName = (name) => {
    if (!name || !String(name).trim()) return null;
    const ntoks = stripSuffix(normTokens(name));
    if (!ntoks.length) return null;
    const joined = ntoks.join(" ");
    if (NAME_TICKER[joined]) return NAME_TICKER[joined];
    let best = null, bestLen = 0;
    for (const [key, tick] of Object.entries(NAME_TICKER)) {
      const kt = key.split(" ");
      if (kt.length > bestLen && (containsSeq(ntoks, kt) || containsSeq(kt, ntoks))) { best = tick; bestLen = kt.length; }
    }
    return best;
  };

  /* ---- tile rendering (one shared helper for every screen) ---- */
  GF._brandTile = (src, label, initials, size) => {
    // Single layer only: a matched logo renders the <img> alone; the initials
    // fallback appears only when there is no match, or if the image fails to
    // load (onerror swaps it in). Initials must never sit behind a transparent
    // logo PNG - that showed through as ghost letters / overlap (seen on the
    // SBI and BSE tiles).
    const ini = GF.esc(initials);
    if (src) {
      const swap = "var s=document.createElement('span');s.className='brandini';s.setAttribute('aria-hidden','true');s.textContent='" + ini.replace(/'/g, "\\'") + "';this.parentNode.replaceChildren(s);";
      return `<span class="brandtile ${size || ""}" role="img" aria-label="${GF.esc(label)}"><img src="${src}" alt="" loading="lazy" onerror="${swap}"></span>`;
    }
    return `<span class="brandtile ${size || ""}" role="img" aria-label="${GF.esc(label)}"><span class="brandini" aria-hidden="true">${ini}</span></span>`;
  };
  GF.bankTileFor = (name, size) => {
    const b = GF.bankMatch(name);
    if (b) return GF._brandTile("assets/banks/" + b.file, b.name, initialsOf(b.name), size);
    if (name && String(name).trim()) return GF._brandTile("", String(name), initialsOf(name), size);
    return "";
  };
  GF.accTile = (a, size) => {
    if (!a) return "";
    const b = GF.bankForAccount(a);
    if (b) return GF._brandTile("assets/banks/" + b.file, b.name, initialsOf(b.name), size);
    if (a.bankName && String(a.bankName).trim()) return GF._brandTile("", a.bankName, initialsOf(a.bankName), size);
    return `<span class="cat" style="background:${GF.uiColor ? GF.uiColor(a.color) : a.color}26">${a.icon}</span>`;
  };
  GF.accChipHTML = (a) => {
    if (!a) return "";
    const b = GF.bankForAccount(a);
    if (b) return GF._brandTile("assets/banks/" + b.file, b.name, initialsOf(b.name), "xs");
    if (a.bankName && String(a.bankName).trim()) return GF._brandTile("", a.bankName, initialsOf(a.bankName), "xs");
    return a.icon || "";
  };
  GF.stockTile = (symbol, name, size) => {
    // Bundled match by ticker or by name; a multi-word company name typed
    // into the symbol field ("Jio Platforms Limited") also resolves by name.
    // Display-only: stored symbol/name are never changed.
    const b = GF.stockMatch(symbol, name) || (/\s/.test(String(symbol || "")) ? GF.stockMatch("", symbol) : null);
    if (b) return GF._brandTile("assets/stocks/" + b.file, b.name, initialsOf(b.name), size);
    const lab = symbol || name;
    if (!lab || !String(lab).trim()) return "";
    // Effective ticker for cache/fetch: a clean stored symbol wins; a
    // name-only add (or a name typed as the symbol) derives its ticker from
    // the well-known name map so the automatic logo can still resolve.
    let tick = normTicker(symbol);
    const symHasSpace = /\s/.test(String(symbol || ""));
    if (symHasSpace || !tick || !/^[A-Z0-9]{2,20}$/.test(tick)) {
      const derived = GF._tickerFromName(name) || GF._tickerFromName(symbol);
      tick = derived || (symHasSpace ? "" : tick);
    }
    if (tick && !/^[A-Z0-9]{2,20}$/.test(tick)) tick = "";
    const cached = tick ? GF._stockLogoCacheGet(tick) : null;
    if (cached) return GF._brandTile(cached, String(lab), initialsOf(name || symbol), size);
    let html = GF._brandTile("", String(lab), initialsOf(name || symbol), size);
    if (tick) {
      const attrs = ' data-ft-ticker="' + GF.esc(tick) + '" data-ft-label="' + GF.esc(String(lab)) + '"';
      html = html.replace("\x3cspan class=\"brandtile", "\x3cspan" + attrs + " class=\"brandtile");
      try { const p = GF._resolveAutoStockLogo(tick); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    }
    return html;
  };

  /* ---- automatic logos for stocks added later (display-only) ---- */
  GF._AUTO_LOGO_BLOCKLIST = { VEDL: 1, MOTHERSON: 1 };
  GF._stockLogoMem = new Map();
  GF._stockLogoFailedAt = new Map();
  GF._stockLogoNotFound = new Set();
  GF._stockLogoInflight = new Map();
  GF._stockLogoCacheGet = (tick) => {
    const t = normTicker(tick);
    if (!t) return null;
    if (GF._stockLogoMem.has(t)) return GF._stockLogoMem.get(t);
    try {
      const v = window.localStorage ? window.localStorage.getItem("ft.stockLogo.v1." + t) : null;
      if (v && v.indexOf("data:image/") === 0) { GF._stockLogoMem.set(t, v); return v; }
    } catch (e) {}
    try {
      const v2 = window.sessionStorage ? window.sessionStorage.getItem("ft.stockLogo.v1." + t) : null;
      if (v2 && v2.indexOf("data:image/") === 0) { GF._stockLogoMem.set(t, v2); return v2; }
    } catch (e) {}
    return null;
  };
  GF._stockLogoCacheSet = (tick, url) => {
    const t = normTicker(tick);
    if (!t || !url) return;
    GF._stockLogoMem.set(t, url);
    try { if (window.localStorage) window.localStorage.setItem("ft.stockLogo.v1." + t, url); } catch (e) {
      try { if (window.sessionStorage) window.sessionStorage.setItem("ft.stockLogo.v1." + t, url); } catch (e2) {}
    }
  };
  const pngDims = (bytes) => {
    if (!bytes || 24 > bytes.length) return null;
    if (!(bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71)) return null;
    const w = ((bytes[16] * 16777216) + (bytes[17] * 65536) + (bytes[18] * 256) + bytes[19]) >>> 0;
    const h = ((bytes[20] * 16777216) + (bytes[21] * 65536) + (bytes[22] * 256) + bytes[23]) >>> 0;
    return { w, h };
  };
  const bytesToBase64 = (bytes) => {
    const CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; bytes.length > i; i += 3) {
      const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      const n = (a * 65536) + ((b === undefined ? 0 : b) * 256) + (c === undefined ? 0 : c);
      out += CH[(n >> 18) & 63] + CH[(n >> 12) & 63] + (b === undefined ? "=" : CH[(n >> 6) & 63]) + (c === undefined ? "=" : CH[n & 63]);
    }
    return out;
  };
  GF._paintAutoStockLogo = (tick, url, label) => {
    const t = normTicker(tick);
    if (!t || !url || typeof document === "undefined" || !document.querySelectorAll) return;
    let els = [];
    try { els = Array.from(document.querySelectorAll('[data-ft-ticker="' + t + '"]')); } catch (e) { return; }
    for (const el of els) {
      const cls = String(el.className || "").split(/\s+/).filter((c) => c === "lg" || c === "sm" || c === "xs");
      const lab = label || el.getAttribute("data-ft-label") || t;
      const tmp = document.createElement("div");
      tmp.innerHTML = GF._brandTile(url, String(lab), initialsOf(lab), cls[0] || "");
      const fresh = tmp.firstChild;
      if (fresh) el.replaceWith(fresh);
    }
  };
  GF._resolveAutoStockLogo = async (symbol, name) => {
    try {
      let tick = normTicker(symbol);
      // A name typed as the symbol, or a name-only add passed with its name,
      // derives its ticker from the well-known name map; without a clean
      // ticker the ticker-keyed logo service can never resolve.
      if ((!tick || !/^[A-Z0-9]{2,20}$/.test(tick) || /\s/.test(String(symbol || ""))) && (name || symbol)) {
        const derived = GF._tickerFromName(name) || GF._tickerFromName(symbol);
        if (derived) tick = derived;
      }
      if (!tick || !/^[A-Z0-9]{2,20}$/.test(tick)) return null;
      if (GF.stockMatch(tick, "")) return null;
      if (GF._AUTO_LOGO_BLOCKLIST[tick]) return null;
      const hit = GF._stockLogoCacheGet(tick);
      if (hit) return hit;
      // Definitive failures (404 on both exchanges, unusable art) are not
      // retried this session. Transient failures (offline, timeout, 5xx)
      // retry after a short cooldown: the 7.0.51 code marked every first
      // failure as attempted for the whole session, so a stock first
      // rendered offline stayed on initials until the app was restarted.
      if (GF._stockLogoNotFound.has(tick)) return null;
      const failedAt = GF._stockLogoFailedAt.get(tick);
      if (failedAt && Date.now() - failedAt < 60000) return null;
      if (GF._stockLogoInflight.has(tick)) return GF._stockLogoInflight.get(tick);
      const fetchFn = (window.fetch || (typeof fetch !== "undefined" ? fetch : null));
      if (!fetchFn) return null;
      const job = (async () => {
        let n404 = 0, transient = false, artBad = false;
        try {
          for (const suf of [".NS", ".BO"]) {
            let res = null;
            try {
              let ctrl = null, timer = null;
              const opts = {};
              try {
                if (typeof AbortController !== "undefined") { ctrl = new AbortController(); opts.signal = ctrl.signal; timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, 8000); }
              } catch (e) {}
              try { res = await fetchFn("https://financialmodelingprep.com/image-stock/" + tick + suf + ".png", opts); }
              finally { if (timer) clearTimeout(timer); }
            } catch (e) { transient = true; res = null; }
            if (!res) { transient = true; continue; }
            if (res.ok === false) { if (res.status === 404) n404++; else transient = true; continue; }
            let blob = null;
            try { blob = res.blob ? await res.blob() : res; } catch (e) { transient = true; continue; }
            if (!blob) { transient = true; continue; }
            const btype = String(blob.type || "");
            if (btype && btype.indexOf("image/") !== 0) { artBad = true; continue; }
            const bsize = typeof blob.size === "number" ? blob.size : 0;
            if (bsize && (50 > bsize || bsize > 262144)) { artBad = true; continue; }
            let bytes = null;
            try {
              if (blob.arrayBuffer) bytes = new Uint8Array(await blob.arrayBuffer());
              else if (res.arrayBuffer) bytes = new Uint8Array(await res.arrayBuffer());
            } catch (e) { transient = true; bytes = null; }
            if (!bytes || 50 > bytes.length || bytes.length > 262144) { if (bytes) artBad = true; else transient = true; continue; }
            const dims = pngDims(bytes);
            if (dims && 48 > dims.w && 48 > dims.h) { artBad = true; continue; }
            const mime = btype || "image/png";
            const url = "data:" + mime + ";base64," + bytesToBase64(bytes);
            GF._stockLogoCacheSet(tick, url);
            GF._paintAutoStockLogo(tick, url, tick);
            GF._stockLogoFailedAt.delete(tick);
            GF._stockLogoNotFound.delete(tick);
            return url;
          }
          if (!transient && (artBad || n404 === 2)) GF._stockLogoNotFound.add(tick);
          else GF._stockLogoFailedAt.set(tick, Date.now());
          return null;
        } finally {
          GF._stockLogoInflight.delete(tick);
        }
      })();
      GF._stockLogoInflight.set(tick, job);
      return await job;
    } catch (e) { return null; }
  };

  GF.stockTileForInv = (invId) => {
    const i = GF.store && GF.store.get ? GF.store.get("investments", invId) : null;
    if (!i) return "";
    // Name-based fallback too: a holding saved without a symbol still shows
    // its logo/initials tile in transaction history instead of a blank row.
    return GF.stockTile(i.symbol, i.name, "");
  };
})();
