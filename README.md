# Sunke Sign · सुनके साइन

**Listen before you sign.** Sunke Sign is a voice-first app for people who can't read the paper in front of them: loan agreements, land papers, rent deeds. They speak to it in **Kannada, Hindi or English**, take a photo of the document, and hear what it really says. It warns them about high interest, land or gold being pledged, blank spaces, and anything that differs from what they were told.

Built for the Scaler × Wispr Flow *Build for Bharat* hackathon. Theme: **Everyday access for all**.

**Try it live:** https://sunke-sign.onrender.com (open in Google Chrome and allow the microphone; the first visit can take about a minute while the free server wakes up).

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000** in **Google Chrome** (the browser's speech recognition is needed for voice input). Allow the microphone when asked.

With a key, the app speaks in a natural Gemini voice (warm, calm style) and caches every line in `.tts-cache/`. Without a key, or once the free daily voice quota is used up, it falls back to the browser's own voice. `?browservoice` forces the browser voice; `?voice=Achernar` tries another Gemini voice.

The interface is a chat, like the messaging apps people already use: tap buttons for every choice, a big mic, a camera button, and a live bar that shows when the app is listening or speaking.

The app starts with **no keys and no `.env` file**. Without a key you can run the full voice flow on the built-in sample documents. To read **photos** of real documents, add a free Gemini key:

```bash
cp .env.example .env   # then put your key in GEMINI_API_KEY
docker compose up --build
```

Without Docker: `node server.js` (Node 20+, no dependencies).

Every push runs [a GitHub check](.github/workflows/docker.yml) that starts the app with `docker compose up` and no keys, and confirms the main screen loads.

**Deploy (free):** on [Render](https://render.com), choose *New → Blueprint* and pick this repo (`render.yaml` is included), then add `GEMINI_API_KEY` in the dashboard.

## The voice flow

1. **Language:** asked in Kannada, Hindi and English. The user answers by voice or taps a button.
2. **What were you told?** For example, "50 हज़ार का लोन है, 2 टका ब्याज". The app reads the numbers back to confirm them: "आपने 50,000 रुपये और 2 प्रतिशत ब्याज कहा। क्या यह सही है?"
3. **Photo** of the document, or pick a sample.
4. **Spoken summary** of 5 short sentences or fewer: the amount, interest per month *and* per year, the duration, and what is pledged.
5. **Spoken warnings**, most serious first, each shown as a red or yellow card:
   - Interest above 24% a year (monthly rates ×12, daily ×365, "2 रुपये सैकड़ा" = 2%/month)
   - Land, gold or other property pledged; power of attorney
   - Blank spaces that could be filled in later
   - Amount or rate that **differs from what the user was told**
   - Late penalties, terms the lender can change, waived rights
6. **Ask anything by voice.** Answers come only from the document. If the paper doesn't cover something, the app says so.
7. **Hear it all again** with one button.

### When things go wrong

| Situation | What the app does |
|---|---|
| Silence for 8 s, noise, or low-confidence speech | "ठीक से सुनाई नहीं दिया, क्या आप दोबारा बोलेंगे?" |
| Two failures in a row | Switches to tap-to-talk: "बटन दबाकर बोलिए" |
| Numbers in speech | Always read back and confirmed, never guessed |
| Blurry or non-document photo | Says it couldn't read it and asks for a retake. Parts it couldn't read are spoken out loud, never summarised |
| No AI key | Main screen still works. Sample documents run on the rule engine; photos say "key not set" |
| AI call fails | Falls back to rule-based summary and keyword answers |
| No speech recognition (non-Chrome) | Type answers in the text box; everything is still spoken back |

The app never says a document is "safe" and never gives legal advice. Serious warnings come from **fixed rules** (`rules.js`), not only from the AI.

## How it's built

- `server.js`: a Node.js server with no dependencies. It serves the app and the `/api/analyze`, `/api/ask`, `/api/tts`, `/api/parse-told` and `/api/status` routes. AI calls have time limits and a backup model.
- `rules.js`: the warning engine (amounts, interest and its period, duration, blanks, keyword checks in English, Hindi and Kannada, and comparison with what the user was told).
- `public/`: the single-page voice app. It uses the browser's **Web Speech API** for speech in and out, so voice needs no key.
- **Gemini** (optional, `GEMINI_API_KEY`) reads the photo, writes the plain-language summary, answers questions grounded in the document, and speaks languages the browser has no voice for (`/api/tts`).
- `samples/`: four test documents (risky Kannada, Hindi and English loans, and a fair bank loan).

Test the rules:

```bash
node test.js
```
