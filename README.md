# MenuHack AI ⚡

Turn favorite comfort foods, fast-food orders and restaurant menus into higher-protein, lower-calorie upgrades — without giving up the foods you love.

Static PWA: HTML + compiled Tailwind CSS + vanilla JS. No build step, no server, $0 hosting.

**Live:** https://ascendaiagencyusa-art.github.io/menuhack-ai/

## Features
- **Upgrade My Favorite Food** — type any meal/order, or tap an example chip
- **Scan Menu / Food Photo** — camera or upload → Gemini vision picks the best order or a homemade swap
- **No Protein Powder** toggle (whole foods only, enforced with an automatic re-check)
- Targets: Under 400 kcal · Under 600 kcal · Max Protein · Custom Macros (Pro)
- Side-by-side Original vs Upgrade cards, "Saves X Calories & Adds +Yg Protein!" badge, 3-step recipe or word-for-word order script
- **My Cheat-Code Vault** (3 saves free, unlimited Pro) + share/copy
- **3 free scans → Pro paywall** ($9.99/mo) with PayPal + unlock-code verifier
- **Instant Demo Mode** works with no API key; paste a free Google AI Studio key for live AI
- Installable PWA (Add to Home Screen on iPhone & Android), offline app shell

## Files
| File | What it is |
|---|---|
| `index.html` | UI |
| `styles.css` | Compiled Tailwind CSS (no CDN needed) |
| `app.js` | All app logic |
| `config.js` | **The only file you edit** — PayPal, price, unlock codes, Gemini model |
| `manifest.json`, `sw.js`, `icons/` | PWA install + offline |
| `_headers` | Cloudflare Pages cache rules |

## Hosting
Already live on **GitHub Pages** (free): every push to `main` redeploys in about a minute.

### Optional: Cloudflare Pages instead (3 steps)
1. Go to **dash.cloudflare.com → Workers & Pages → Create → Pages → Connect to Git** and pick this repo (`menuhack-ai`).
2. Framework preset: **None**. Build command: *(leave empty)*. Build output directory: **`/`**. Click **Save and Deploy**.
3. Open your `*.pages.dev` URL on your phone → Share → **Add to Home Screen**. Every push to `main` redeploys automatically.


## Turn on PayPal (edit `config.js`)
Pick one option:
- **A — Auto-unlock subscription (recommended):** set `PAYPAL_CLIENT_ID` (developer.paypal.com → Apps & Credentials → Live) and `PAYPAL_PLAN_ID` (PayPal Business → Subscriptions → create a $9.99/month plan → copy the `P-…` ID). Pro unlocks the moment the buyer approves.
- **B — Hosted button:** set `PAYPAL_CLIENT_ID` + `PAYPAL_HOSTED_BUTTON_ID`. You email buyers an unlock code.
- **C — PayPal.me:** set `PAYPAL_ME_LINK` (e.g. `https://paypal.me/yourname`). You email buyers an unlock code.

Also set `SUPPORT_EMAIL` so buyers know where codes come from.

## Unlock codes
Default code: **`MENUHACK-PRO-2027`** — replace it before launch.

To make a new code, open any browser console (F12) and run:
```js
crypto.subtle.digest("SHA-256", new TextEncoder().encode("YOUR-NEW-CODE")).then(b=>console.log([...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")))
```
Paste the printed hash into `PRO_CODE_HASHES` in `config.js` (codes are case-insensitive; type them in CAPS when hashing).

## Live AI (Gemini)
Every visitor gets live AI through a free Cloudflare Worker (`worker/worker.js`, deployed as `menuhack-ai` at https://menuhack-ai.ascendai-agency.workers.dev). The Gemini key is stored there as the secret `GEMINI_API_KEY` — never in this repo. The Worker only accepts requests from this site and rate-limits each visitor (12/min). If Gemini is busy, the app shows a quick estimate instead of an error.

To change the key: Cloudflare dashboard → Workers & Pages → menuhack-ai → Settings → Variables and Secrets → `GEMINI_API_KEY`.

Users can still paste their own key under 🔑 to use their personal quota.

## Honest limits
- Pro status, scan counts and the vault live in the browser's localStorage — clearing site data resets them, and a technical user can bypass the paywall. For a stricter paywall, add a small server (e.g. Cloudflare Worker) that verifies PayPal subscriptions.
- Gemini's free tier has daily limits; heavy traffic falls back to quick estimates until the limit resets.

---
Nutritional estimates and recipe swaps are for informational and culinary inspiration purposes only, not medical advice.
