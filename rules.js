// Fixed warning rules. These run on every document, with or without an AI key,
// so serious warnings never depend only on model judgment.
// Languages: English, Hindi (Devanagari) and Kannada.

const HINDI_DIGITS = '०१२३४५६७८९';
const KANNADA_DIGITS = '೦೧೨೩೪೫೬೭೮೯';
const norm = (s) =>
  String(s || '')
    .replace(/[०-९]/g, (d) => HINDI_DIGITS.indexOf(d))
    .replace(/[೦-೯]/g, (d) => KANNADA_DIGITS.indexOf(d))
    .replace(/[ \t]+/g, ' ');

// The whole line around a match, so warning cards quote complete sentences.
const lineAt = (t, i) => t.slice(t.lastIndexOf('\n', i) + 1, (t.indexOf('\n', i) + 1 || t.length + 1) - 1).trim();

const num = (s) => parseFloat(String(s).replace(/,/g, ''));

const MULT_WORDS = 'lakh|lac|लाख|ಲಕ್ಷ|crore|करोड़|करोड|ಕೋಟಿ|hazaar|hazar|hajar|thousand|हज़ार|हजार|ಸಾವಿರ';
const MULT = [
  [/^(lakh|lac|लाख|ಲಕ್ಷ)/i, 100000],
  [/^(crore|करोड़|करोड|ಕೋಟಿ)/i, 10000000],
  [/^(hazaar|hazar|hajar|thousand|हज़ार|हजार|ಸಾವಿರ)/i, 1000],
];
const PERCENT = '%|percent|per\\s*cent|प्रतिशत|pratishat|टका|taka|ಶೇಕಡಾ|ಶೇಕಡ|ಪ್ರತಿಶತ';

// Find rupee amounts: "₹50,000", "Rs. 50000", "50,000 रुपये", "1.5 lakh", "50 हज़ार", "40 ಸಾವಿರ ರೂಪಾಯಿ".
function findAmounts(text) {
  const t = norm(text);
  const out = [];
  const re = new RegExp(`(?:₹|rs\\.?|inr|रु\\.?|रुपये|रुपए|ರೂ\\.?)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${MULT_WORDS})?\\s*(\\/-|rupees|rupaye|रुपये|रुपए|रु|ರೂಪಾಯಿ|ರೂ)?`, 'gi');
  let m;
  while ((m = re.exec(t))) {
    const hasCurrency = /₹|rs|inr|रु|ರೂ/i.test(m[0]) || m[2] || m[3];
    if (!hasCurrency) continue;
    let v = num(m[1]);
    if (m[2]) for (const [r, k] of MULT) if (r.test(m[2])) v *= k;
    if (v >= 100) out.push(v);
  }
  return out;
}

const PERIODS = [
  ['month', /(per\s*month|a\s*month|monthly|p\.?\s*m\.?|प्रति\s*माह|प्रतिमाह|माह|महीने|महीना|मासिक|mahina|mahine|ತಿಂಗಳಿಗೆ|ತಿಂಗಳ|ಮಾಸಿಕ|tingalige)/i],
  ['year', /(per\s*annum|p\.?\s*a\.?|per\s*year|a\s*year|yearly|annual|annually|वार्षिक|सालाना|प्रति\s*वर्ष|साल|वर्ष|saal|salana|ವರ್ಷಕ್ಕೆ|ವಾರ್ಷಿಕ|ವರ್ಷ|varshakke)/i],
  ['day', /(per\s*day|daily|प्रतिदिन|रोज़|रोज|दैनिक|roz|ದಿನಕ್ಕೆ|ಪ್ರತಿದಿನ|dinakke)/i],
];
const PER_YEAR = { month: 12, year: 1, day: 365 };

// Find interest rates and the period they apply to.
// Also handles "2 रुपये सैकड़ा" (rupees per hundred, which means % per month).
function findRates(text) {
  const t = norm(text);
  const out = [];
  const re = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${PERCENT})`, 'gi');
  let m;
  while ((m = re.exec(t))) {
    const around = t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
    const after = t.slice(m.index, m.index + m[0].length + 40);
    let period = null;
    for (const [p, r] of PERIODS) if (r.test(after)) { period = p; break; }
    if (!period) for (const [p, r] of PERIODS) if (r.test(around)) { period = p; break; }
    const isInterest = /(interest|byaaj|byaj|ब्याज|सूद|sood|rate|दर|ಬಡ್ಡಿ|baddi)/i.test(around);
    const isPenalty = /(penalty|late|जुर्माना|विलंब|देरी|dand|दंड|ದಂಡ|ತಡ)/i.test(around);
    out.push({ rate: num(m[1]), period, isInterest, isPenalty, quote: lineAt(t, m.index) });
  }
  const sk = /(\d+(?:\.\d+)?)\s*(?:रुपये|रुपए|rupaye|rupees|rs)?\s*(सैकड़ा|सैकडा|saikda|sekda|per\s*hundred)/gi;
  while ((m = sk.exec(t))) {
    out.push({ rate: num(m[1]), period: 'month', isInterest: true, isPenalty: false, quote: lineAt(t, m.index) });
  }
  return out;
}

function findDuration(text) {
  const t = norm(text);
  const m = t.match(/(\d+)\s*(months?|महीने|महीनों|माह|mahine|ತಿಂಗಳ)/i);
  if (m) return { months: +m[1] };
  const y = t.match(/(\d+)\s*(years?|साल|वर्ष|saal|ವರ್ಷ)/i);
  if (y) return { months: +y[1] * 12 };
  return null;
}

const annual = (r) => (r && r.period ? r.rate * PER_YEAR[r.period] : null);

// Keyword checks: [id, severity, icon, regex, messages]
const KEYWORDS = [
  ['land', 'red', 'land',
    /(mortgage|khasra|khatauni|khata\s*no|survey\s*no|plot\s*no|agricultural\s*land|ज़मीन|जमीन|भूमि|खसरा|खतौनी|बंधक|रेहन|rehan|ಜಮೀನು|ಜಮೀನ|ಭೂಮಿ|ಸರ್ವೆ\s*ನಂಬರ್|ಸರ್ವೇ|ಅಡಮಾನ|ಪಹಣಿ)/i,
    { hi: 'इस कागज़ में ज़मीन गिरवी या बंधक रखने की बात है।', en: 'This paper puts land up as security (mortgage).', kn: 'ಈ ಕಾಗದದಲ್ಲಿ ಜಮೀನನ್ನು ಅಡಮಾನ ಇಡುವ ವಿಷಯ ಇದೆ.' }],
  ['gold', 'red', 'gold',
    /(gold|jewell?ery|ornament|सोना|सोने|ज़ेवर|जेवर|गहने|ಚಿನ್ನ|ಒಡವೆ|ಆಭರಣ)/i,
    { hi: 'इस कागज़ में सोना या गहने गिरवी रखने की बात है।', en: 'This paper pledges gold or jewellery.', kn: 'ಈ ಕಾಗದದಲ್ಲಿ ಚಿನ್ನ ಅಥವಾ ಒಡವೆಗಳನ್ನು ಒತ್ತೆ ಇಡುವ ವಿಷಯ ಇದೆ.' }],
  ['pledge', 'red', 'lock',
    /(pledge|collateral|hypothecat|security\s+for\s+the\s+loan|गिरवी|girvi|कब्ज़ा|कब्जा|kabza|possession|ಒತ್ತೆ|ಗಿರವಿ|ಸ್ವಾಧೀನ)/i,
    { hi: 'इस कागज़ में कुछ गिरवी रखा जा रहा है। ध्यान से पूछिए क्या।', en: 'Something is being pledged as security. Ask exactly what.', kn: 'ಈ ಕಾಗದದಲ್ಲಿ ಏನನ್ನೋ ಒತ್ತೆ ಇಡಲಾಗುತ್ತಿದೆ. ಏನು ಎಂದು ಸರಿಯಾಗಿ ಕೇಳಿ.' }],
  ['poa', 'red', 'lock',
    /(power\s+of\s+attorney|मुख्तारनामा|मुख़्तारनामा|पावर\s*ऑफ\s*अटॉर्नी|ಪವರ್\s*ಆಫ್\s*ಅಟಾರ್ನಿ|ಮುಖ್ತಿಯಾರ್)/i,
    { hi: 'इसमें मुख्तारनामा है। इससे दूसरा व्यक्ति आपकी जगह फैसले ले सकता है।', en: 'This includes a power of attorney: someone else can act for you.', kn: 'ಇದರಲ್ಲಿ ಪವರ್ ಆಫ್ ಅಟಾರ್ನಿ ಇದೆ. ಇದರಿಂದ ಬೇರೆಯವರು ನಿಮ್ಮ ಪರವಾಗಿ ನಿರ್ಧಾರ ತೆಗೆದುಕೊಳ್ಳಬಹುದು.' }],
  ['penalty', 'yellow', 'rupee',
    /(penalty|late\s*fee|late\s*payment|default\s*charge|जुर्माना|विलंब\s*शुल्क|दंड|ದಂಡ)/i,
    { hi: 'देर से पैसे देने पर जुर्माना लगेगा।', en: 'There is a penalty for late payment.', kn: 'ತಡವಾಗಿ ಹಣ ಕೊಟ್ಟರೆ ದಂಡ ಕಟ್ಟಬೇಕಾಗುತ್ತದೆ.' }],
  ['change', 'yellow', 'pen',
    /(may\s+(change|revise|vary|modify)|at\s+(its|the\s+lender'?s)\s+(sole\s+)?discretion|बदल\s*सकता|बदल\s*सकते|परिवर्तन\s*कर\s*सकता|ಬದಲಾಯಿಸಬಹುದು)/i,
    { hi: 'देने वाला बाद में शर्तें बदल सकता है।', en: 'The lender can change the terms later.', kn: 'ಸಾಲ ಕೊಡುವವರು ನಂತರ ಷರತ್ತುಗಳನ್ನು ಬದಲಾಯಿಸಬಹುದು.' }],
  ['waiver', 'yellow', 'pen',
    /(waive|shall\s+not\s+(challenge|dispute)|no\s+objection|कोई\s*आपत्ति\s*नहीं|अधिकार\s*छोड़|दावा\s*नहीं|ತಕರಾರು\s*ಮಾಡುವಂತಿಲ್ಲ|ಆಕ್ಷೇಪಣೆ\s*ಇಲ್ಲ)/i,
    { hi: 'इसमें लिखा है कि आप बाद में शिकायत या दावा नहीं कर सकते।', en: 'You give up the right to dispute this later.', kn: 'ನಂತರ ನೀವು ದೂರು ಅಥವಾ ತಕರಾರು ಮಾಡುವಂತಿಲ್ಲ ಎಂದು ಇದರಲ್ಲಿ ಬರೆದಿದೆ.' }],
];

const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const PER = {
  hi: { month: 'महीने का', year: 'साल का', day: 'रोज़ का' },
  en: { month: 'a month', year: 'a year', day: 'a day' },
  kn: { month: 'ತಿಂಗಳಿಗೆ', year: 'ವರ್ಷಕ್ಕೆ', day: 'ದಿನಕ್ಕೆ' },
};
const per = (lang, p) => PER[lang][p] || '';

function analyze(text, told) {
  const t = norm(text);
  const amounts = findAmounts(t);
  const rates = findRates(t);
  const interest = rates.filter((r) => !r.isPenalty).sort((a, b) => (annual(b) || 0) - (annual(a) || 0))[0] || null;
  const facts = {
    amount: amounts.length ? Math.max(...amounts) : null,
    rate: interest ? interest.rate : null,
    period: interest ? interest.period : null,
    annualRate: annual(interest),
    duration: findDuration(t),
    // Signature and witness lines are meant to be blank; other blanks are a risk.
    blanks: String(text || '').split('\n')
      .filter((l) => !/(signature|sign\b|witness|हस्ताक्षर|अंगूठा|गवाह|ಸಹಿ|ಹೆಬ್ಬೆಟ್ಟು|ಸಾಕ್ಷಿ)/i.test(l))
      .reduce((n, l) => n + (l.match(/_{4,}|\.{6,}|…{2,}|\[\s*\]/g) || []).length, 0),
  };

  const flags = [];
  const add = (id, severity, icon, msg, quote) => flags.push({ id, severity, icon, msg, quote: quote || '' });
  const { rate, period, annualRate } = facts;

  if (annualRate !== null && annualRate > 24) {
    add('interest', 'red', 'rupee', {
      hi: `ब्याज बहुत ज़्यादा है: ${rate} प्रतिशत ${per('hi', period)}, यानी साल का ${fmt(annualRate)} प्रतिशत।`,
      en: `Interest is very high: ${rate}% ${per('en', period)}, which is ${fmt(annualRate)}% a year.`,
      kn: `ಬಡ್ಡಿ ತುಂಬಾ ಹೆಚ್ಚಾಗಿದೆ: ${per('kn', period)} ${rate} ಶೇಕಡಾ, ಅಂದರೆ ವರ್ಷಕ್ಕೆ ${fmt(annualRate)} ಶೇಕಡಾ.`,
    }, interest.quote);
  } else if (interest && !interest.period) {
    add('interest-period', 'yellow', 'rupee', {
      hi: `ब्याज ${interest.rate} प्रतिशत लिखा है, पर यह साफ़ नहीं कि महीने का है या साल का। ज़रूर पूछिए।`,
      en: `Interest is ${interest.rate}%, but it does not say per month or per year. Ask.`,
      kn: `ಬಡ್ಡಿ ${interest.rate} ಶೇಕಡಾ ಎಂದು ಬರೆದಿದೆ, ಆದರೆ ತಿಂಗಳಿಗೋ ವರ್ಷಕ್ಕೋ ಎಂದು ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ. ಖಂಡಿತ ಕೇಳಿ.`,
    }, interest.quote);
  }

  if (facts.blanks > 0) {
    add('blanks', 'red', 'blank', {
      hi: `कागज़ में ${facts.blanks} जगह खाली छोड़ी गई है। बाद में वहाँ कुछ भी लिखा जा सकता है।`,
      en: `${facts.blanks} space(s) are left blank. Anything could be written there later.`,
      kn: `ಕಾಗದದಲ್ಲಿ ${facts.blanks} ಜಾಗ ಖಾಲಿ ಬಿಡಲಾಗಿದೆ. ನಂತರ ಅಲ್ಲಿ ಏನು ಬೇಕಾದರೂ ಬರೆಯಬಹುದು.`,
    });
  }

  for (const [id, sev, icon, re, msg] of KEYWORDS) {
    const m = t.match(re);
    if (!m) continue;
    // "No property is pledged" / "कोई ज़मीन गिरवी नहीं" / "ಒತ್ತೆ ಇಲ್ಲ" should not raise a security warning.
    if (['land', 'gold', 'pledge', 'poa'].includes(id)) {
      const before = t.slice(Math.max(0, m.index - 30), m.index);
      const after = t.slice(m.index, m.index + m[0].length + 25);
      if (/\b(no|not|without|nil|none)\b/i.test(before) || /नहीं|नही|ಇಲ್ಲ/.test(after)) continue;
    }
    if (id === 'pledge' && flags.some((f) => f.id === 'land' || f.id === 'gold')) continue;
    add(id, sev, icon, { ...msg }, lineAt(t, m.index));
  }

  if (told) for (const f of compareTold(facts, told)) flags.push(f);

  const order = { red: 0, yellow: 1 };
  flags.sort((a, b) => order[a.severity] - order[b.severity]);
  for (const f of flags) for (const k in f.msg) f.msg[k] = f.msg[k].replace(/\s{2,}/g, ' ').replace(/\s+([,.।])/g, '$1').trim();
  return { facts, flags };
}

// What the user was told, parsed from their speech.
function parseTold(speech) {
  if (!speech) return null;
  const t = norm(speech);
  const amounts = findAmounts(t);
  // Speech often drops "rupees": also accept a bare "50000" or "50 हज़ार".
  if (!amounts.length) {
    for (const m of t.matchAll(new RegExp(`(\\d+(?:,\\d+)*(?:\\.\\d+)?)\\s*(${MULT_WORDS})?`, 'gi'))) {
      if (new RegExp(`^\\s*(${PERCENT})`, 'i').test(t.slice(m.index + m[1].length))) continue;
      let v = num(m[1]);
      if (m[2]) for (const [r, k] of MULT) if (r.test(m[2])) v *= k;
      if (v >= 100) amounts.push(v);
    }
  }
  const rate = findRates(t)[0] || null;
  return {
    amount: amounts.length ? Math.max(...amounts) : null,
    rate: rate ? rate.rate : null,
    period: rate ? rate.period : null,
  };
}

function compareTold(facts, told) {
  const out = [];
  if (told.amount && facts.amount && Math.abs(told.amount - facts.amount) / told.amount > 0.02) {
    const a = fmt(told.amount);
    const b = fmt(facts.amount);
    out.push({ id: 'told-amount', severity: 'red', icon: 'rupee', quote: '', msg: {
      hi: `आपको ${a} रुपये बताया गया था, पर कागज़ में ${b} रुपये लिखा है।`,
      en: `You were told ₹${a}, but the paper says ₹${b}.`,
      kn: `ನಿಮಗೆ ${a} ರೂಪಾಯಿ ಎಂದು ಹೇಳಲಾಗಿತ್ತು, ಆದರೆ ಕಾಗದದಲ್ಲಿ ${b} ರೂಪಾಯಿ ಎಂದು ಬರೆದಿದೆ.`,
    } });
  }
  if (told.rate && facts.rate) {
    // If the user didn't say per month or per year, it matches if either reading fits.
    const toldYear = told.period ? told.rate * PER_YEAR[told.period] : null;
    const docYear = facts.annualRate;
    const same = toldYear !== null && docYear !== null
      ? Math.abs(toldYear - docYear) < 0.5
      : told.rate === facts.rate;
    if (!same) {
      out.push({ id: 'told-rate', severity: 'red', icon: 'rupee', quote: '', msg: {
        hi: `आपको ${told.rate} प्रतिशत ${per('hi', told.period)} बताया गया था, पर कागज़ में ${facts.rate} प्रतिशत ${per('hi', facts.period)} लिखा है।`,
        en: `You were told ${told.rate}% ${per('en', told.period)}, but the paper says ${facts.rate}% ${per('en', facts.period)}.`,
        kn: `ನಿಮಗೆ ${per('kn', told.period)} ${told.rate} ಶೇಕಡಾ ಎಂದು ಹೇಳಲಾಗಿತ್ತು, ಆದರೆ ಕಾಗದದಲ್ಲಿ ${per('kn', facts.period)} ${facts.rate} ಶೇಕಡಾ ಎಂದು ಬರೆದಿದೆ.`,
      } });
    }
  }
  return out;
}

// Plain summary built from the rules alone, used when no AI key is set.
function basicSummary(f, lang) {
  const yearly = f.annualRate && f.period !== 'year';
  const s = {
    hi: ['यह एक लोन का कागज़ लगता है।',
      f.amount && `रकम ${fmt(f.amount)} रुपये है।`,
      f.rate && `ब्याज ${f.rate} प्रतिशत ${per('hi', f.period)} है` + (yearly ? `, यानी साल का ${fmt(f.annualRate)} प्रतिशत।` : '।'),
      f.duration && `समय ${f.duration.months} महीने का है।`],
    en: ['This looks like a loan agreement.',
      f.amount && `The amount is ₹${fmt(f.amount)}.`,
      f.rate && `Interest is ${f.rate}% ${per('en', f.period)}` + (yearly ? `, which is ${fmt(f.annualRate)}% a year.` : '.'),
      f.duration && `The duration is ${f.duration.months} months.`],
    kn: ['ಇದು ಸಾಲದ ಕಾಗದದಂತೆ ಕಾಣುತ್ತದೆ.',
      f.amount && `ಮೊತ್ತ ${fmt(f.amount)} ರೂಪಾಯಿ.`,
      f.rate && `ಬಡ್ಡಿ ${per('kn', f.period)} ${f.rate} ಶೇಕಡಾ` + (yearly ? `, ಅಂದರೆ ವರ್ಷಕ್ಕೆ ${fmt(f.annualRate)} ಶೇಕಡಾ.` : '.'),
      f.duration && `ಅವಧಿ ${f.duration.months} ತಿಂಗಳು.`],
  }[lang] || [];
  return s.filter(Boolean).map((x) => x.replace(/\s{2,}/g, ' '));
}

// Keyword answer from the document, used when no AI key is set.
const TOPICS = [
  /(interest|byaaj|byaj|ब्याज|सूद|rate|दर|प्रतिशत|%|ಬಡ್ಡಿ|ಶೇಕಡ)/i,
  /(late|time|देर|समय पर|jurmana|जुर्माना|penalty|na de|नहीं दे|ತಡ|ದಂಡ|ಕೊಡದಿದ್ದರೆ|ಕಟ್ಟದಿದ್ದರೆ)/i,
  /(land|zameen|zamin|ज़मीन|जमीन|girvi|गिरवी|gold|सोना|security|बंधक|ಜಮೀನು|ಜಮೀನ|ಭೂಮಿ|ಚಿನ್ನ|ಒತ್ತೆ|ಅಡಮಾನ)/i,
  /(amount|kitna|kitne|कितना|कितने|rakam|रकम|rupees|रुपये|ಎಷ್ಟು|ಮೊತ್ತ|ರೂಪಾಯಿ)/i,
  /(month|mahine|महीने|duration|kab tak|कब तक|kisht|किश्त|emi|installment|ತಿಂಗಳ|ಕಂತು|ಅವಧಿ)/i,
];
function keywordAnswer(text, question) {
  const q = norm(question);
  const sentences = norm(text).split(/\n|(?<=[।!?])\s+|(?<=\.)\s+(?=[A-Z])/).filter((x) => x.length > 8);
  for (const topic of TOPICS) {
    if (!topic.test(q)) continue;
    const hit = sentences.find((s) => topic.test(s));
    return hit ? { found: true, quote: hit } : { found: false, quote: '' };
  }
  // No known topic: match on the longest shared word.
  const words = q.split(/\s+/).filter((w) => w.length > 3).sort((a, b) => b.length - a.length);
  for (const w of words) {
    const hit = sentences.find((s) => s.toLowerCase().includes(w.toLowerCase()));
    if (hit) return { found: true, quote: hit };
  }
  return { found: false, quote: '' };
}

module.exports = { analyze, parseTold, basicSummary, keywordAnswer, findAmounts, findRates };
