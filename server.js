// Sunke Sign server: serves the app and the /api routes. Node stdlib only.
const http = require('http');
const fs = require('fs');
const path = require('path');
const rules = require('./rules');

const PORT = process.env.PORT || 3000;
const KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
// Free tier allows about 10 speech requests a day per model, so rotate through all speech models.
const TTS_MODELS = (process.env.GEMINI_TTS_MODELS || 'gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts,gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts').split(',');
const ttsBlockedUntil = {}; // model -> time its quota resets
const TTS_VOICE = process.env.GEMINI_TTS_VOICE || 'Sulafat'; // Google describes it as "warm"
const TTS_STYLE = 'Warm, calm and caring, like a kind elder sister explaining something important to a family member. Natural and unhurried, with gentle pauses. Serious but reassuring when warning about danger.';
// Generated speech is cached on disk, so a line is only generated once.
const TTS_DIR = path.join(__dirname, '.tts-cache');
fs.mkdirSync(TTS_DIR, { recursive: true });
const crypto = require('crypto');
const PUBLIC = path.join(__dirname, 'public');
const SAMPLES = path.join(__dirname, 'samples');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };

const send = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')); }
      catch { reject(new Error('bad_json')); }
    });
  });
}

const listSamples = () =>
  fs.readdirSync(SAMPLES).filter((f) => f.endsWith('.txt')).map((f) => {
    const text = fs.readFileSync(path.join(SAMPLES, f), 'utf8');
    return { id: f.replace(/\.txt$/, ''), title: text.split('\n')[0].trim(), text };
  });

// One Gemini call that returns JSON. Throws on any failure so the caller can fall back.
// Gemini text and vision calls go through the Interactions API: new API keys can no longer use
// the older generateContent endpoint for text models. Tries each model in turn, each with a time
// limit, so a busy, retired or out-of-quota model never freezes the app.
const MODELS = [MODEL, ...(process.env.GEMINI_BACKUP_MODELS || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite').split(',')];
const lowerTypes = (x) => (Array.isArray(x) ? x.map(lowerTypes) : x && typeof x === 'object'
  ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'type' && typeof v === 'string' ? v.toLowerCase() : lowerTypes(v)]))
  : x);
async function gemini(parts, schema) {
  const input = parts.map((p) => (p.inline_data
    ? { type: 'image', mime_type: p.inline_data.mime_type, data: p.inline_data.data }
    : { type: 'text', text: p.text }));
  let last;
  for (const model of MODELS) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          model,
          input,
          response_format: { type: 'text', mime_type: 'application/json', schema: lowerTypes(schema) },
          generation_config: { thinking_level: 'low' },
        }),
      });
      if (!r.ok) throw new Error(`gemini ${model} ${r.status}: ${(await r.text()).slice(0, 160)}`);
      const j = await r.json();
      const txt = (j.steps || []).flatMap((st) => st.content || []).map((c) => c.text || '').join('');
      return JSON.parse(txt);
    } catch (e) {
      last = e;
      console.error(e.name === 'TimeoutError' ? `gemini ${model}: timed out` : e.message);
    }
  }
  throw last;
}

const LANG_NAME = { hi: 'simple spoken Hindi in Devanagari script', en: 'plain, simple English words only (no Hindi or Hinglish)', kn: 'simple spoken Kannada in Kannada script' };

const READ_SCHEMA = {
  type: 'OBJECT',
  properties: {
    readable: { type: 'BOOLEAN' },
    text: { type: 'STRING' },
    unreadable: { type: 'ARRAY', items: { type: 'STRING' } },
    summary: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['readable', 'text', 'unreadable', 'summary'],
};

async function readDocument(image, lang) {
  const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(image || '');
  if (!m) throw new Error('bad_image');
  return gemini([
    { inline_data: { mime_type: m[1], data: m[2] } },
    { text: `You help a person who cannot read understand a document before they sign it.
1. Transcribe ALL text in the photo exactly, in its original language, into "text". Keep the original line breaks (one line of the document per line) and keep blank lines like "______" as they appear.
2. If the photo is not a document or is too blurry to read, set readable=false.
3. List in "unreadable" any parts you could not read (e.g. "bottom of page, handwritten lines"), described in ${LANG_NAME[lang]}.
4. Write "summary": at most 5 very short sentences in ${LANG_NAME[lang]}, for someone who cannot read: what the document is, who the two parties are, the money amount, the interest per month AND per year, the duration or instalment, and anything pledged (land, gold, house). Say numbers plainly. Use ONLY what is written. Never say the document is safe. Never give legal advice.` },
  ], READ_SCHEMA);
}

const ASK_SCHEMA = {
  type: 'OBJECT',
  properties: { found: { type: 'BOOLEAN' }, answer: { type: 'STRING' }, quote: { type: 'STRING' } },
  required: ['found', 'answer', 'quote'],
};

async function askDocument(text, question, lang) {
  return gemini([{ text: `Document text:
"""
${text.slice(0, 20000)}
"""
A person who cannot read asked (by voice, transcription may contain errors): "${question}"
Answer ONLY from the document. In "answer", reply in ${LANG_NAME[lang]}, max 2 short sentences, starting with what the document says. Put the exact supporting line in "quote".
If the document does not cover it, set found=false and answer that the paper says nothing about it.
Never invent anything, never say it is safe, never give legal advice.` }], ASK_SCHEMA);
}

async function api(req, res, url) {
  if (url.pathname === '/api/status' && req.method === 'GET') {
    return send(res, 200, { keySet: !!KEY, model: MODEL });
  }
  if (url.pathname === '/api/samples' && req.method === 'GET') {
    return send(res, 200, listSamples().map(({ id, title }) => ({ id, title })));
  }
  if (req.method !== 'POST') return send(res, 404, { error: 'not_found' });

  let body;
  try { body = await readBody(req); }
  catch (e) { return send(res, e.message === 'too_large' ? 413 : 400, { error: e.message }); }
  const lang = LANG_NAME[body.lang] ? body.lang : 'hi';

  // Spoken audio for devices whose browser has no Hindi voice.
  if (url.pathname === '/api/tts') {
    if (!KEY) return send(res, 503, { error: 'key_not_set' });
    const text = String(body.text || '').slice(0, 800);
    if (!text) return send(res, 400, { error: 'missing' });
    const voice = /^[A-Z][a-z]{2,15}$/.test(body.voice || '') ? body.voice : TTS_VOICE;
    const hash = (...k) => path.join(TTS_DIR, crypto.createHash('sha1').update(k.join('|')).digest('hex') + '.wav');
    const file = hash(voice, TTS_STYLE, text);
    const cached = [file, hash(TTS_MODELS[0], voice, TTS_STYLE, text)].find((f) => fs.existsSync(f));
    if (cached) {
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'max-age=86400' });
      return fs.createReadStream(cached).pipe(res);
    }
    for (const model of TTS_MODELS) {
      if ((ttsBlockedUntil[model] || 0) > Date.now()) continue;
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            contents: [{ parts: [{ text, speech_metadata: { style: TTS_STYLE } }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
          }),
        });
        if (r.status === 429 || r.status === 404) {
          // Out of quota (or model not available): skip it until the reset time Google gives.
          const delay = +(((await r.text()).match(/"retryDelay":\s*"(\d+)s"/) || [])[1] || 3600);
          ttsBlockedUntil[model] = Date.now() + delay * 1000;
          console.error(`tts ${model}: ${r.status}, skipping for ${Math.round(delay / 60)} min`);
          continue;
        }
        if (!r.ok) throw new Error(`tts_${r.status}: ${(await r.text()).slice(0, 200)}`);
        const part = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!part) throw new Error('tts_empty');
        const wav = Buffer.from(part.data, 'base64');
        fs.writeFile(file, wav, () => {});
        res.writeHead(200, { 'Content-Type': part.mimeType || 'audio/wav' });
        return res.end(wav);
      } catch (e) {
        console.error(e.message);
      }
    }
    // All speech models are out of quota or failing: the browser falls back to its own voice.
    return send(res, 503, { error: 'tts_unavailable' });
  }

  if (url.pathname === '/api/parse-told') {
    return send(res, 200, rules.parseTold(body.text) || {});
  }

  if (url.pathname === '/api/analyze') {
    const told = rules.parseTold(body.told);
    let text = '';
    let summary = null;
    let unreadable = [];
    let source = 'rules';

    if (body.sampleId) {
      const s = listSamples().find((x) => x.id === body.sampleId);
      if (!s) return send(res, 404, { error: 'no_sample' });
      text = s.text;
    } else if (body.image) {
      if (!KEY) return send(res, 503, { error: 'key_not_set' });
      try {
        const r = await readDocument(body.image, lang);
        if (!r.readable || r.text.trim().length < 20) return send(res, 422, { error: 'unreadable', unreadable: r.unreadable || [] });
        text = r.text;
        summary = r.summary;
        unreadable = r.unreadable || [];
        source = 'ai';
      } catch (e) {
        console.error(e.message);
        return send(res, 502, { error: 'ai_failed' });
      }
    } else {
      return send(res, 400, { error: 'no_document' });
    }

    // A summary for samples too, when a key is set. Saved per sample and language, so the
    // wording stays the same and its spoken audio comes from the cache next time.
    const sumFile = body.sampleId && path.join(TTS_DIR, `summary-${body.sampleId}-${lang}.json`);
    if (!summary && sumFile && fs.existsSync(sumFile)) {
      summary = JSON.parse(fs.readFileSync(sumFile, 'utf8'));
      source = 'ai';
    }
    if (!summary && KEY) {
      try {
        const r = await gemini([{ text: `Summarise this document in at most 5 very short sentences in ${LANG_NAME[lang]}, for someone who cannot read: what it is, the parties, amount, interest per month AND per year, duration, anything pledged. Use only what is written. Never say it is safe.\n"""\n${text}\n"""` }],
          { type: 'OBJECT', properties: { summary: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['summary'] });
        summary = r.summary;
        source = 'ai';
        if (sumFile) fs.writeFile(sumFile, JSON.stringify(summary), () => {});
      } catch (e) { console.error(e.message); }
    }

    const { facts, flags } = rules.analyze(text, told);
    if (!summary) summary = rules.basicSummary(facts, lang);
    return send(res, 200, { text, summary, unreadable, facts, flags, told, source });
  }

  if (url.pathname === '/api/ask') {
    const text = String(body.text || '');
    const question = String(body.question || '').slice(0, 500);
    if (!text || !question) return send(res, 400, { error: 'missing' });
    if (KEY) {
      try { return send(res, 200, { ...(await askDocument(text, question, lang)), source: 'ai' }); }
      catch (e) { console.error(e.message); }
    }
    return send(res, 200, { ...rules.keywordAnswer(text, question), answer: '', source: 'rules' });
  }

  return send(res, 404, { error: 'not_found' });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'server_error' });
  }
}).listen(PORT, () => console.log(`Sunke Sign on http://localhost:${PORT} (AI key ${KEY ? 'set' : 'not set'})`));
