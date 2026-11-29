// Sunke Sign: a chat-style voice assistant that looks like the messaging apps people already use.
// Listening: browser Web Speech API (no key). Speaking: the browser's voice for the language
// if it has one, otherwise Gemini speech from the server (Chrome has no built-in Kannada voice).
const $ = (id) => document.getElementById(id);
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const chat = $('chat');
const mic = $('micBtn');
const SPEECH_LANG = { hi: 'hi-IN', kn: 'kn-IN', en: 'en-IN' };

const T = {
  hi: {
    langOk: 'ठीक है, हम हिंदी में बात करेंगे।',
    askTold: 'इस कागज़ के बारे में आपको क्या बताया गया है? जैसे, कितने का लोन है और ब्याज कितना है?',
    confirmTold: (p) => `आपने ${[p.amount && fmt(p.amount) + ' रुपये', p.rate && p.rate + ' प्रतिशत ब्याज ' + per('hi', p.period)].filter(Boolean).join(' और ')} कहा। क्या यह सही है?`,
    askPhoto: 'अब कागज़ की फ़ोटो लीजिए। पूरा कागज़ दिखे और रोशनी अच्छी हो।',
    reading: 'कागज़ पढ़ रही हूँ, थोड़ा रुकिए।',
    summaryIntro: 'इस कागज़ में यह लिखा है।',
    unreadable: 'यह हिस्सा पढ़ा नहीं गया: ',
    warnings: (n) => `मुझे ${n} बातें मिलीं जिन पर ध्यान देना ज़रूरी है।`,
    noFlags: 'हमारी जाँच में कोई बड़ी ख़तरे वाली बात नहीं मिली। फिर भी जो समझ न आए, ज़रूर पूछिए।',
    advice: 'साइन करने से पहले किसी भरोसेमंद व्यक्ति या मुफ़्त कानूनी सहायता से बात करें।',
    askQ: 'आप इस कागज़ के बारे में कुछ भी पूछ सकते हैं। क्या पूछना है? या बस कहिए।',
    askMoreQ: 'और कुछ पूछना है?',
    thinking: 'देख रही हूँ…',
    docSays: 'कागज़ में लिखा है:',
    notInDoc: 'कागज़ में इसके बारे में कुछ नहीं लिखा है।',
    notHeard: 'ठीक से सुनाई नहीं दिया। क्या आप दोबारा बोलेंगे?',
    tapMode: 'अब नीचे हरा बटन दबाकर बोलिए।',
    tapLabel: 'दबाकर बोलिए',
    speakLabel: 'बोलिए',
    listening: 'अब बोलिए…',
    bye: 'किसी भी संदेश पर "सुनें" दबाकर उसे फिर से सुन सकते हैं। ध्यान रखिए।',
    errKey: 'फ़ोटो पढ़ने के लिए AI की चाबी सेट नहीं है। अभी नमूना कागज़ चुनिए।',
    errUnreadable: 'फ़ोटो साफ़ नहीं है, कागज़ पढ़ा नहीं जा सका। रोशनी में, पास से, दोबारा फ़ोटो लीजिए।',
    errAi: 'कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश कीजिए।',
    takePhoto: 'कागज़ की फ़ोटो लें',
    replay: 'फिर से सुनें',
    askMore: 'और पूछें',
    newDoc: 'नया कागज़',
    showText: 'कागज़ का पूरा लिखा हुआ देखें',
    summaryTitle: 'कागज़ में क्या है',
    orSample: 'या नमूना कागज़ चुनिए:',
    online: 'तैयार है',
    speakingStatus: 'बोल रही है…',
    listeningStatus: 'सुन रही है… अब बोलिए',
    thinkingStatus: 'कागज़ देख रही है…',
    tapStatus: 'नीचे हरा बटन दबाकर बोलिए',
    listenBtn: 'सुनें', sevRed: 'गंभीर', sevYellow: 'ध्यान दें', verdictStop: 'साइन करने से पहले रुकिए', verdictOk: 'कोई बड़ा ख़तरा नहीं मिला', countRed: 'गंभीर', countYellow: 'ध्यान दें', liveSpeaking: 'बोल रही है · रोकने के लिए दबाएँ', liveListening: 'सुन रही है… अब बोलिए', liveThinking: 'कागज़ देख रही है…', liveTap: 'हरा बटन दबाकर बोलिए',
  },
  kn: {
    langOk: 'ಸರಿ, ನಾವು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡೋಣ.',
    askTold: 'ಈ ಕಾಗದದ ಬಗ್ಗೆ ನಿಮಗೆ ಏನು ಹೇಳಿದ್ದಾರೆ? ಉದಾಹರಣೆಗೆ, ಎಷ್ಟು ಸಾಲ ಮತ್ತು ಬಡ್ಡಿ ಎಷ್ಟು?',
    confirmTold: (p) => `ನೀವು ${[p.amount && fmt(p.amount) + ' ರೂಪಾಯಿ', p.rate && per('kn', p.period) + ' ' + p.rate + ' ಶೇಕಡಾ ಬಡ್ಡಿ'].filter(Boolean).join(' ಮತ್ತು ')} ಎಂದು ಹೇಳಿದಿರಿ. ಇದು ಸರಿಯೇ?`,
    askPhoto: 'ಈಗ ಕಾಗದದ ಫೋಟೋ ತೆಗೆಯಿರಿ. ಪೂರ್ತಿ ಕಾಗದ ಕಾಣಲಿ, ಬೆಳಕು ಚೆನ್ನಾಗಿರಲಿ.',
    reading: 'ಕಾಗದವನ್ನು ಓದುತ್ತಿದ್ದೇನೆ, ಸ್ವಲ್ಪ ಕಾಯಿರಿ.',
    summaryIntro: 'ಈ ಕಾಗದದಲ್ಲಿ ಹೀಗೆ ಬರೆದಿದೆ.',
    unreadable: 'ಈ ಭಾಗ ಓದಲು ಆಗಲಿಲ್ಲ: ',
    warnings: (n) => `ಗಮನಿಸಬೇಕಾದ ${n} ವಿಷಯಗಳು ಸಿಕ್ಕಿವೆ.`,
    noFlags: 'ನಮ್ಮ ಪರಿಶೀಲನೆಯಲ್ಲಿ ದೊಡ್ಡ ಅಪಾಯದ ವಿಷಯ ಸಿಗಲಿಲ್ಲ. ಆದರೂ ಅರ್ಥವಾಗದ್ದನ್ನು ಖಂಡಿತ ಕೇಳಿ.',
    advice: 'ಸಹಿ ಮಾಡುವ ಮೊದಲು ನಂಬಿಕೆಯ ವ್ಯಕ್ತಿ ಅಥವಾ ಉಚಿತ ಕಾನೂನು ನೆರವಿನವರ ಜೊತೆ ಮಾತನಾಡಿ.',
    askQ: 'ಈ ಕಾಗದದ ಬಗ್ಗೆ ಏನು ಬೇಕಾದರೂ ಕೇಳಬಹುದು. ಏನು ಕೇಳಬೇಕು? ಇಲ್ಲವಾದರೆ ಸಾಕು ಎನ್ನಿ.',
    askMoreQ: 'ಇನ್ನೇನಾದರೂ ಕೇಳಬೇಕೇ?',
    thinking: 'ನೋಡುತ್ತಿದ್ದೇನೆ…',
    docSays: 'ಕಾಗದದಲ್ಲಿ ಹೀಗೆ ಬರೆದಿದೆ:',
    notInDoc: 'ಕಾಗದದಲ್ಲಿ ಇದರ ಬಗ್ಗೆ ಏನೂ ಬರೆದಿಲ್ಲ.',
    notHeard: 'ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಹೇಳುತ್ತೀರಾ?',
    tapMode: 'ಈಗ ಕೆಳಗಿನ ಹಸಿರು ಬಟನ್ ಒತ್ತಿ ಮಾತನಾಡಿ.',
    tapLabel: 'ಒತ್ತಿ ಮಾತನಾಡಿ',
    speakLabel: 'ಮಾತನಾಡಿ',
    listening: 'ಈಗ ಮಾತನಾಡಿ…',
    bye: 'ಯಾವುದೇ ಸಂದೇಶದ "ಕೇಳಿ" ಒತ್ತಿ ಅದನ್ನು ಮತ್ತೆ ಕೇಳಬಹುದು. ಜಾಗರೂಕರಾಗಿರಿ.',
    errKey: 'ಫೋಟೋ ಓದಲು AI ಕೀ ಸೆಟ್ ಆಗಿಲ್ಲ. ಈಗ ಮಾದರಿ ಕಾಗದವನ್ನು ಆರಿಸಿ.',
    errUnreadable: 'ಫೋಟೋ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ, ಕಾಗದ ಓದಲು ಆಗಲಿಲ್ಲ. ಬೆಳಕಿನಲ್ಲಿ, ಹತ್ತಿರದಿಂದ ಮತ್ತೆ ಫೋಟೋ ತೆಗೆಯಿರಿ.',
    errAi: 'ಏನೋ ತೊಂದರೆಯಾಯಿತು. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    takePhoto: 'ಕಾಗದದ ಫೋಟೋ ತೆಗೆಯಿರಿ',
    replay: 'ಮತ್ತೆ ಕೇಳಿ',
    askMore: 'ಇನ್ನಷ್ಟು ಕೇಳಿ',
    newDoc: 'ಹೊಸ ಕಾಗದ',
    showText: 'ಕಾಗದದ ಪೂರ್ತಿ ಬರಹ ನೋಡಿ',
    summaryTitle: 'ಕಾಗದದಲ್ಲಿ ಏನಿದೆ',
    orSample: 'ಅಥವಾ ಮಾದರಿ ಕಾಗದ ಆರಿಸಿ:',
    online: 'ಸಿದ್ಧವಾಗಿದೆ',
    speakingStatus: 'ಮಾತನಾಡುತ್ತಿದೆ…',
    listeningStatus: 'ಕೇಳುತ್ತಿದೆ… ಈಗ ಮಾತನಾಡಿ',
    thinkingStatus: 'ಕಾಗದ ನೋಡುತ್ತಿದೆ…',
    tapStatus: 'ಕೆಳಗಿನ ಹಸಿರು ಬಟನ್ ಒತ್ತಿ ಮಾತನಾಡಿ',
    listenBtn: 'ಕೇಳಿ', sevRed: 'ಗಂಭೀರ', sevYellow: 'ಗಮನಿಸಿ', verdictStop: 'ಸಹಿ ಮಾಡುವ ಮೊದಲು ನಿಲ್ಲಿ', verdictOk: 'ದೊಡ್ಡ ಅಪಾಯ ಕಂಡುಬಂದಿಲ್ಲ', countRed: 'ಗಂಭೀರ', countYellow: 'ಗಮನಿಸಿ', liveSpeaking: 'ಮಾತನಾಡುತ್ತಿದೆ · ನಿಲ್ಲಿಸಲು ಒತ್ತಿ', liveListening: 'ಕೇಳುತ್ತಿದೆ… ಈಗ ಮಾತನಾಡಿ', liveThinking: 'ಕಾಗದ ನೋಡುತ್ತಿದೆ…', liveTap: 'ಹಸಿರು ಬಟನ್ ಒತ್ತಿ ಮಾತನಾಡಿ',
  },
  en: {
    langOk: 'Okay, we will talk in English.',
    askTold: 'What were you told about this paper? For example, how much is the loan and what is the interest?',
    confirmTold: (p) => `You said ${[p.amount && 'rupees ' + fmt(p.amount), p.rate && p.rate + ' percent interest ' + per('en', p.period)].filter(Boolean).join(' and ')}. Is that right?`,
    askPhoto: 'Now take a photo of the paper. Show the whole page in good light.',
    reading: 'Reading the paper, please wait.',
    summaryIntro: 'Here is what this paper says.',
    unreadable: 'I could not read this part: ',
    warnings: (n) => `I found ${n} things you must pay attention to.`,
    noFlags: 'Our checks found no major danger signs. Still, ask about anything that is unclear.',
    advice: 'Before signing, talk to someone you trust or to free legal aid.',
    askQ: 'You can ask anything about this paper. What would you like to ask? Or say done.',
    askMoreQ: 'Anything else you want to ask?',
    thinking: 'Checking…',
    docSays: 'The paper says:',
    notInDoc: 'The paper says nothing about this.',
    notHeard: 'I could not hear you clearly. Could you say that again?',
    tapMode: 'Now press the green button below and speak.',
    tapLabel: 'Press and speak',
    speakLabel: 'Speak',
    listening: 'Speak now…',
    bye: 'Press "Listen" on any message to hear it again. Take care.',
    errKey: 'The AI key is not set, so photos cannot be read yet. Please choose a sample paper.',
    errUnreadable: 'The photo is not clear enough to read. Please take it again, closer and in good light.',
    errAi: 'Something went wrong. Please try again.',
    takePhoto: 'Take a photo of the paper',
    replay: 'Hear it again',
    askMore: 'Ask more',
    newDoc: 'New paper',
    showText: 'See the full text of the paper',
    summaryTitle: 'What the paper says',
    orSample: 'Or pick a sample paper:',
    online: 'Ready',
    speakingStatus: 'Speaking…',
    listeningStatus: 'Listening… speak now',
    thinkingStatus: 'Reading the paper…',
    tapStatus: 'Press the green button and speak',
    listenBtn: 'Listen', sevRed: 'Serious', sevYellow: 'Check', verdictStop: 'Stop before you sign', verdictOk: 'No major danger found', countRed: 'serious', countYellow: 'to check', liveSpeaking: 'Speaking · tap to stop', liveListening: 'Listening… speak now', liveThinking: 'Reading the paper…', liveTap: 'Press the green button and speak',
  },
};

// Shown before a language is chosen.
const MULTI = {
  online: 'ಸಹಿ ಮಾಡುವ ಮೊದಲು ಕೇಳಿ · साइन से पहले सुनिए',
  listening: 'ಮಾತನಾಡಿ · बोलिए · Speak now',
  speaking: 'ಮಾತನಾಡುತ್ತಿದೆ · बोल रही है · Speaking',
  tap: 'ಹಸಿರು ಬಟನ್ ಒತ್ತಿ · हरा बटन दबाइए · Press green button',
  thinking: '…',
};

// The first question is asked in all three languages, each in its own voice.
const GREETING = [
  ['kn', 'ನಮಸ್ಕಾರ! ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಲು "ಕನ್ನಡ" ಎನ್ನಿ.'],
  ['hi', 'नमस्ते! हिंदी के लिए "हिंदी" कहिए।'],
  ['en', 'Hello! For English, say "English".'],
];
const LANG_CHOICES = [
  { label: 'ಕನ್ನಡ', sub: 'Kannada', value: 'ಕನ್ನಡ' },
  { label: 'हिंदी', sub: 'Hindi', value: 'हिंदी' },
  { label: 'English', sub: 'ಇಂಗ್ಲಿಷ್ · अंग्रेज़ी', value: 'English' },
];

let lang = 'hi';
let langChosen = false;
let told = '';
let doc = null;
let busy = false;
let keySet = false;
let samples = [];
let typed = null; // resolves the current wait with typed or tapped text
let tapWait = null; // resolves when the mic is pressed in tap-to-talk mode
let micBlocked = false; // mic permission denied: typing and buttons only
let audio = null; // Gemini speech currently playing

const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const PER = {
  hi: { month: 'महीने का', year: 'साल का', day: 'रोज़ का' },
  kn: { month: 'ತಿಂಗಳಿಗೆ', year: 'ವರ್ಷಕ್ಕೆ', day: 'ದಿನಕ್ಕೆ' },
  en: { month: 'a month', year: 'a year', day: 'a day' },
};
const per = (l, p) => PER[l][p] || '';
const t = (k, ...a) => (typeof T[lang][k] === 'function' ? T[lang][k](...a) : T[lang][k]);
const FLAG_ICON = { rupee: 'rupee', land: 'land', gold: 'gold', lock: 'lock', blank: 'blank', pen: 'pen' };

const isNo = (s) => /(nahi|nahin|नहीं|नही|\bna\b|^ना|\bno\b|galat|गलत|wrong|not|ಇಲ್ಲ|illa|ಬೇಡ|ತಪ್ಪು)/i.test(s);
const isEnd = (s) => s.split(/\s+/).length <= 4 &&
  /(bas|बस|ho gaya|हो गया|kuch nahi|कुछ नहीं|nahi|नहीं|\bno\b|nothing|done|that'?s all|khatam|खत्म|ख़त्म|धन्यवाद|thank|ಸಾಕು|saaku|ಮುಗಿಯಿತು|ಅಷ್ಟೇ|ಇಲ್ಲ|ಬೇಡ|ಧನ್ಯವಾದ)/i.test(s);

// ---------- Small DOM helpers ----------

const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const scrollDown = () => requestAnimationFrame(() => { chat.scrollTop = chat.scrollHeight; });
const icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function add(node) {
  hideTyping();
  chat.append(node);
  scrollDown();
  return node;
}

// ---------- Status: header line + live bar above the input ----------

function setStatus(kind) {
  const L = langChosen ? T[lang] : null;
  const text = {
    speaking: L ? L.speakingStatus : MULTI.speaking,
    listening: L ? L.listeningStatus : MULTI.listening,
    thinking: L ? L.thinkingStatus : MULTI.thinking,
    tap: L ? L.tapStatus : MULTI.tap,
  }[kind] || (L ? L.online : MULTI.online);
  $('statusText').textContent = text;
  document.querySelector('.bar').classList.toggle('busy', !!kind);

  const live = $('live');
  const liveText = {
    speaking: L ? L.liveSpeaking : MULTI.speaking,
    listening: L ? L.liveListening : MULTI.listening,
    thinking: L ? L.liveThinking : MULTI.thinking,
    tap: L ? L.liveTap : MULTI.tap,
  }[kind];
  live.hidden = !liveText;
  if (liveText) {
    live.className = 'live ' + kind;
    $('liveText').textContent = liveText;
    live.querySelector('.live-icon').innerHTML = kind === 'tap' ? icon('mic') : '<i></i><i></i><i></i><i></i>';
    scrollDown();
  }
  mic.classList.toggle('tap', kind === 'tap');
}

// ---------- Chat rendering ----------

// A message bubble. App messages get a "Listen" button to hear them again.
function bubble(who, fill, speakText, speakLang) {
  const d = el('div', 'msg ' + who);
  fill(d);
  const meta = el('div', 'meta');
  if (who === 'them' && speakText) {
    const p = el('button', 'play');
    p.type = 'button';
    p.innerHTML = icon('volume') + `<span>${(T[speakLang || lang] || T.hi).listenBtn}</span>`;
    p.onclick = () => { stopSpeaking(); speak(speakText, speakLang || lang, d); };
    meta.append(p);
  }
  meta.append(el('span', '', time()));
  if (who === 'me') meta.insertAdjacentHTML('beforeend', icon('checks', 'ticks'));
  d.append(meta);
  return add(d);
}

const textBubble = (who, text, l) => bubble(who, (d) => d.append(el('div', 'text', text)), who === 'them' ? text : null, l);

function note(text, ic = 'info') {
  const n = el('div', 'note');
  n.innerHTML = icon(ic);
  n.append(el('span', '', text));
  add(n);
}

let typingEl = null;
function showTyping() {
  hideTyping();
  typingEl = el('div', 'msg them typing');
  typingEl.innerHTML = '<span></span><span></span><span></span>';
  chat.append(typingEl);
  scrollDown();
}
function hideTyping() { if (typingEl) { typingEl.remove(); typingEl = null; } }

function card(cls, iconName, title, opts = {}) {
  return bubble('them', (d) => {
    d.classList.add('card', cls);
    const head = el('div', 'card-head');
    head.innerHTML = `<div class="card-icon">${icon(iconName)}</div>`;
    const right = el('div');
    if (opts.sev) right.append(el('span', 'sev', opts.sev));
    right.append(el('div', 'card-title', title));
    head.append(right);
    d.append(head);
    if (opts.body) d.append(el('div', 'body', opts.body));
    if (opts.quote) d.append(el('q', '', opts.quote));
    if (opts.fullText) {
      const det = el('details');
      det.append(el('summary', '', t('showText')), el('pre', '', opts.fullText));
      d.append(det);
    }
  }, opts.speak);
}

function verdict(flags) {
  const red = flags.filter((f) => f.severity === 'red').length;
  const yellow = flags.length - red;
  const v = el('div', 'verdict ' + (red ? 'red' : 'green'));
  v.setAttribute('role', 'status');
  v.innerHTML = `<div class="v-top">${icon(red ? 'alert' : 'check')}<h3></h3></div>`;
  v.querySelector('h3').textContent = red ? t('verdictStop') : t('verdictOk');
  if (flags.length) {
    const c = el('div', 'counts');
    if (red) c.innerHTML += `<span class="count"><b>${red}</b> ${t('countRed')}</span>`;
    if (yellow) c.innerHTML += `<span class="count"><b>${yellow}</b> ${t('countYellow')}</span>`;
    v.append(c);
  }
  add(v);
}

// Tap buttons. items: {label, sub?, icon?, value?, primary?}
function choices(items, onPick, cls = '') {
  const box = el('div', 'choices ' + cls);
  for (const it of items) {
    const b = el('button', 'btn' + (it.primary ? ' primary' : ''));
    b.type = 'button';
    b.innerHTML = (it.icon ? icon(it.icon) : '') + '<span class="lbl"></span>';
    b.querySelector('.lbl').textContent = it.label;
    if (it.sub) b.querySelector('.lbl').append(el('span', 'sub', it.sub));
    b.onclick = () => {
      if (box.classList.contains('used')) return;
      box.classList.add('used');
      b.classList.add('picked');
      onPick(it);
    };
    box.append(b);
  }
  return add(box);
}
const closeChoices = (box) => box && box.classList.add('used');

function hero() {
  const h = el('section', 'hero');
  h.innerHTML = `
    <div class="badge">${icon('shield')}</div>
    <h2>Sunke Sign</h2>
    <p class="names">ಸುನ್ಕೆ ಸೈನ್ · सुनके साइन</p>
    <ul>
      <li><span class="lang">ಕ</span><span>ಸಹಿ ಮಾಡುವ ಮೊದಲು ಕಾಗದದಲ್ಲಿ ಏನಿದೆ ಎಂದು ಓದಿ ಹೇಳುತ್ತೇನೆ.</span></li>
      <li><span class="lang">हि</span><span>साइन करने से पहले मैं कागज़ पढ़कर सुनाऊँगी।</span></li>
      <li><span class="lang">EN</span><span>I read your paper out loud before you sign.</span></li>
    </ul>`;
  const b = el('button', 'btn primary');
  b.type = 'button';
  b.innerHTML = icon('play', 'fill') + '<span class="lbl">ಪ್ರಾರಂಭಿಸಿ<span class="sub">शुरू करें · Start</span></span>';
  b.onclick = () => {
    b.disabled = true;
    h.style.opacity = '.55';
    run(async () => {
      await voicesReady;
      await chooseLanguage();
      told = await getTold();
      await documentStep();
    });
  };
  h.append(b);
  add(h);
}

// ---------- Speaking ----------

// Chrome loads its voice list asynchronously; wait for it before choosing a voice.
const voicesReady = new Promise((resolve) => {
  if (!('speechSynthesis' in window)) return resolve();
  if (speechSynthesis.getVoices().length) return resolve();
  speechSynthesis.addEventListener('voiceschanged', resolve, { once: true });
  setTimeout(resolve, 2000);
});

function voiceFor(l) {
  if (!('speechSynthesis' in window)) return null;
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(l));
  if (l === 'en') return vs.find((v) => /en-IN/i.test(v.lang)) || vs.find((v) => /google/i.test(v.name)) || vs[0] || null;
  return vs.find((v) => /google/i.test(v.name)) || vs[0] || null;
}

function browserSay(text, l, voice) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = SPEECH_LANG[l];
    if (voice) u.voice = voice;
    u.rate = 0.95;
    let done = false;
    const finish = () => { if (done) return; done = true; resolve(); };
    u.onend = finish;
    u.onerror = finish;
    setTimeout(finish, 4000 + text.length * 110); // Chrome sometimes never fires onend
    speechSynthesis.speak(u);
  });
}

const ttsCache = new Map(); // text -> Promise<object URL | null>
let cloudDownUntil = 0;
function fetchTts(text) {
  if (!ttsCache.has(text)) {
    ttsCache.set(text, fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice: voiceName }) })
      .then(async (r) => {
        if (r.status === 503) cloudDownUntil = Date.now() + 10 * 60 * 1000; // out of quota: use the browser voice for a while
        return r.ok ? URL.createObjectURL(await r.blob()) : null;
      })
      .catch(() => null));
  }
  return ttsCache.get(text);
}

async function cloudSay(text) {
  const url = await fetchTts(text);
  if (!url) { ttsCache.delete(text); return false; }
  await new Promise((resolve) => {
    audio = new Audio(url);
    audio.onended = audio.onerror = audio.onpause = resolve;
    audio.play().catch(resolve);
  });
  audio = null;
  return true;
}

// With a key, speech uses the natural Gemini voice. ?browservoice forces the browser's own voice,
// and ?voice=Name tries another Gemini voice (e.g. ?voice=Achernar).
const params = new URLSearchParams(location.search);
const forceBrowser = params.has('browservoice');
const voiceName = params.get('voice') || '';
const needsCloud = (l) => keySet && Date.now() > cloudDownUntil && (!forceBrowser || (l !== 'en' && !voiceFor(l)));

let speakingEl = null;
async function speak(text, l = lang, bubbleEl = null) {
  mic.classList.add('speaking');
  setStatus('speaking');
  if (bubbleEl) { speakingEl = bubbleEl; bubbleEl.classList.add('speaking'); }
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      speechSynthesis.cancel();
      await new Promise((r) => setTimeout(r, 80)); // speaking right after cancel can be dropped in Chrome
    }
    if (needsCloud(l) && (await cloudSay(text))) return;
    await browserSay(text, l, voiceFor(l));
  } finally {
    if (bubbleEl) bubbleEl.classList.remove('speaking');
    if (speakingEl === bubbleEl) speakingEl = null;
    mic.classList.remove('speaking');
    setStatus('');
  }
}

// Show a message bubble and speak it.
async function say(text, l = lang) {
  const b = textBubble('them', text, l);
  await speak(text, l, b);
}

// Start fetching cloud speech early so it plays without a gap.
const prefetch = (...texts) => texts.forEach((x) => needsCloud(lang) && fetchTts(x));

function stopSpeaking() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (audio) audio.pause();
}

// ---------- Listening ----------

// Wait for one spoken, typed or tapped answer. Resolves null on silence or error.
function listen(ms = 8000, l = lang) {
  return new Promise((resolve) => {
    let done = false;
    let rec = null;
    const finish = (v) => {
      if (done) return;
      done = true;
      typed = null;
      try { rec && rec.abort(); } catch {}
      mic.classList.remove('listening');
      setStatus('');
      resolve(v);
    };
    typed = (text) => finish({ text, confidence: 1 });
    if (!SR || micBlocked) return; // typing or buttons only
    rec = new SR();
    rec.lang = SPEECH_LANG[l];
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => { mic.classList.add('listening'); setStatus('listening'); };
    rec.onresult = (e) => {
      const r = e.results[0][0];
      finish({ text: r.transcript, confidence: r.confidence });
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        micBlocked = true;
        note('Microphone is blocked. Allow it from the icon in the address bar and reload, or type below. · माइक बंद है, नीचे लिखकर जवाब दे सकते हैं।', 'mic');
      }
      finish(null);
    };
    rec.onend = () => setTimeout(() => finish(null), 300);
    try { rec.start(); } catch { finish(null); }
    setTimeout(() => finish(null), ms);
  });
}

function waitForTap() {
  setStatus('tap');
  return new Promise((resolve) => {
    tapWait = () => { tapWait = null; typed = null; setStatus(''); resolve(true); };
    typed = (text) => { tapWait = null; typed = null; setStatus(''); resolve(text); };
  });
}

// Get one answer, retrying on silence, noise or low confidence.
async function hear(l = lang) {
  let fails = 0;
  for (;;) {
    let r;
    if (fails >= 2) {
      const tap = await waitForTap();
      r = typeof tap === 'string' ? { text: tap, confidence: 1 } : await listen(10000, l);
    } else {
      r = await listen(8000, l);
    }
    if (!r && micBlocked) continue; // typing only: keep waiting
    if (r && r.text.trim() && (!r.confidence || r.confidence >= 0.4)) {
      textBubble('me', r.text.trim());
      return r.text.trim();
    }
    fails++;
    await say(fails === 2 ? T[l].tapMode : T[l].notHeard, l);
  }
}

async function ask(prompt) {
  await say(prompt);
  return hear();
}

async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await r.json();
  } catch {
    return { error: 'network' };
  }
}

// ---------- Flow ----------

async function chooseLanguage() {
  let picked = null;
  GREETING.forEach(([l, x]) => needsCloud(l) && fetchTts(x));
  const bubbles = GREETING.map(([l, x]) => [l, x, textBubble('them', x, l)]);
  choices(LANG_CHOICES, (it) => { picked = it.value; stopSpeaking(); if (typed) typed(it.value); }, 'cols-3');
  for (const [l, x, b] of bubbles) {
    if (picked) break;
    await speak(x, l, b);
  }
  // Listen in Hindi: it transcribes "Kannada" and "English" reliably too.
  const a = picked ? (textBubble('me', picked), picked) : await hear('hi');
  closeChoices(chat.querySelector('.choices:not(.used)'));
  lang = /ಕನ್ನಡ|कन्नड|kannada|kanada|canada/i.test(a) ? 'kn'
    : /english|इंग्लिश|अंग्रेज़ी|अंग्रेजी|angrezi|inglish/i.test(a) ? 'en' : 'hi';
  langChosen = true;
  document.documentElement.lang = lang;
  setStatus('');
  prefetch(t('langOk'), t('askTold'), t('askPhoto'), t('reading'), t('notHeard'));
  await say(t('langOk'));
}

// Ask what the user was told, and read the numbers back before using them.
async function getTold() {
  for (let i = 0; i < 2; i++) {
    const s = await ask(t('askTold'));
    const p = await post('/api/parse-told', { text: s });
    if (!p.amount && !p.rate) return s;
    const c = await ask(t('confirmTold', p));
    if (!isNo(c)) return s;
  }
  return '';
}

async function downscale(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// Wait for a photo (camera button or the big button) or a sample paper.
function waitForDoc() {
  $('camBtn').classList.add('wanted');
  return new Promise((resolve) => {
    const boxes = [];
    const done = (v) => {
      $('camBtn').classList.remove('wanted');
      $('photo').onchange = null;
      boxes.forEach(closeChoices);
      resolve(v);
    };
    $('photo').onchange = async () => {
      const f = $('photo').files[0];
      $('photo').value = '';
      if (!f) return;
      const image = await downscale(f);
      bubble('me', (d) => { d.classList.add('photo'); const img = el('img'); img.src = image; img.alt = 'Photo of the paper'; d.append(img); });
      done({ image });
    };
    const photoBox = choices([{ label: t('takePhoto'), icon: 'camera', primary: true }], () => {
      photoBox.classList.remove('used'); // the file picker may be cancelled; keep the button usable
      $('photo').click();
    });
    boxes.push(photoBox);
    if (samples.length) {
      add(el('div', 'label-chip', t('orSample').replace(/:$/, '')));
      boxes.push(choices(samples.map((x) => ({ label: x.title, icon: 'file', value: x.id })), (it) => {
        textBubble('me', it.label);
        done({ sampleId: it.value });
      }));
    }
  });
}

async function speakResults(res) {
  const sumText = t('summaryIntro') + ' ' + res.summary.join(' ');
  prefetch(sumText, t('warnings', res.flags.length), ...res.flags.map((f) => f.msg[lang]), t('advice'));
  verdict(res.flags);
  const s = card('summary', 'file', t('summaryTitle'), { body: res.summary.join(' '), fullText: res.text, speak: sumText });
  await speak(sumText, lang, s);
  if (res.unreadable.length) await say(t('unreadable') + res.unreadable.join(', '));
  if (!res.flags.length) {
    const g = card('green', 'check', t('noFlags'), { speak: t('noFlags') });
    return speak(t('noFlags'), lang, g);
  }
  await say(t('warnings', res.flags.length));
  for (const f of res.flags) {
    const c = card(f.severity, FLAG_ICON[f.icon] || 'alert', f.msg[lang], {
      sev: f.severity === 'red' ? t('sevRed') : t('sevYellow'), quote: f.quote, speak: f.msg[lang],
    });
    await speak(f.msg[lang], lang, c);
  }
  if (res.flags.some((f) => f.severity === 'red')) await say(t('advice'));
}

async function questions() {
  let q = await ask(t('askQ'));
  while (!isEnd(q)) {
    setStatus('thinking');
    showTyping();
    const r = await post('/api/ask', { text: doc.text, question: q, lang });
    hideTyping();
    setStatus('');
    if (r.error) await say(t('errAi'));
    else if (r.source === 'ai') await say(r.answer || t('notInDoc'));
    else await say(r.found ? t('docSays') + ' ' + r.quote : t('notInDoc'));
    q = await ask(t('askMoreQ'));
  }
}

async function documentStep() {
  prefetch(t('reading'));
  await say(t('askPhoto'));
  for (;;) {
    const choice = await waitForDoc();
    const rb = textBubble('them', t('reading'));
    speak(t('reading'), lang, rb);
    showTyping();
    const res = await post('/api/analyze', { ...choice, lang, told });
    hideTyping();
    if (!res.error) { doc = res; break; }
    const key = { key_not_set: 'errKey', unreadable: 'errUnreadable' }[res.error] || 'errAi';
    if (res.unreadable) for (const u of res.unreadable) textBubble('them', t('unreadable') + u);
    await say(t(key));
  }
  prefetch(t('askQ'), t('askMoreQ'), t('bye'));
  await speakResults(doc);
  await questions();
  await finish();
}

async function finish() {
  await say(t('bye'));
  choices([
    { label: t('replay'), icon: 'replay', value: 'replay' },
    { label: t('askMore'), icon: 'question', value: 'more' },
    { label: t('newDoc'), icon: 'newdoc', value: 'new' },
  ], (it) => run(async () => {
    textBubble('me', it.label);
    if (it.value === 'replay') await speakResults(doc);
    if (it.value === 'more') await questions();
    if (it.value === 'new') { told = await getTold(); return documentStep(); }
    await finish();
  }));
}

async function run(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } finally { busy = false; setStatus(''); }
}

// ---------- Composer ----------

const input = $('typeInput');
const sendTyped = () => {
  const v = input.value.trim();
  if (!v || !typed) return;
  input.value = '';
  mic.classList.remove('has-text');
  typed(v);
};
input.addEventListener('input', () => mic.classList.toggle('has-text', !!input.value.trim()));
$('typeForm').onsubmit = (e) => { e.preventDefault(); sendTyped(); };

mic.onclick = () => {
  if (mic.classList.contains('has-text')) return sendTyped();
  if (tapWait) return tapWait();
  if (audio || speechSynthesis.speaking) stopSpeaking(); // tap to interrupt
};
$('live').onclick = () => { if (audio || speechSynthesis.speaking) stopSpeaking(); };

(async function init() {
  try {
    const s = await (await fetch('/api/status')).json();
    keySet = s.keySet;
    samples = await (await fetch('/api/samples')).json();
  } catch {}
  hero();
  if (!SR) note('Voice input needs Google Chrome. You can type below. · आवाज़ के लिए Google Chrome खोलें।', 'mic');
  if (!keySet) note('AI key not set: photos can\'t be read yet. Sample papers still work.');
})();
