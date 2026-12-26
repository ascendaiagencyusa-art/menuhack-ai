/* MenuHack AI — app logic (vanilla JS, no build step) */
(() => {
  "use strict";

  const CFG = Object.assign({
    FREE_SCANS: 3,
    PRICE_LABEL: "$9.99/mo",
    GEMINI_MODEL: "gemini-flash-latest",
    AI_PROXY_URL: "",
    PAYPAL_CLIENT_ID: "",
    PAYPAL_PLAN_ID: "",
    PAYPAL_HOSTED_BUTTON_ID: "",
    PAYPAL_ME_LINK: "",
    SUPPORT_EMAIL: "",
    PRO_CODE_HASHES: []
  }, window.MENUHACK_CONFIG || {});

  const FREE_VAULT_LIMIT = 3;
  const K = { used: "mh_scans_used", pro: "mh_pro", key: "mh_api_key", vault: "mh_vault", prefs: "mh_prefs" };

  // ---------- storage helpers ----------
  const store = {
    get(k, fallback) {
      try { const v = localStorage.getItem(k); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* blocked */ } }
  };

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  };

  // ---------- state ----------
  const state = {
    tab: "text",
    image: null, // { base64, mime, dataUrl }
    prefs: Object.assign({ noPowder: true, target: "u600" }, store.get(K.prefs, {})),
    lastResult: null,
    busy: false
  };

  const isPro = () => !!store.get(K.pro, null);
  const scansUsed = () => Math.max(0, Number(store.get(K.used, 0)) || 0);
  const scansLeft = () => Math.max(0, CFG.FREE_SCANS - scansUsed());
  const apiKey = () => (store.get(K.key, "") || "").trim();
  const proxyUrl = () => String(CFG.AI_PROXY_URL || "").trim();
  const liveAI = () => !!(apiKey() || proxyUrl());
  const vault = () => { const v = store.get(K.vault, []); return Array.isArray(v) ? v : []; };

  // ---------- toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.style.opacity = "0"; }, 2200);
  }

  // ---------- header / badges ----------
  function renderBadges() {
    const txt = isPro() ? "⚡ PRO · Unlimited" : `Free Scans Left: ${scansLeft()}/${CFG.FREE_SCANS}`;
    [$("scanBadge"), $("scanBadgeMobile")].forEach((b) => {
      b.textContent = txt;
      b.classList.toggle("border-emerald-500/50", isPro());
      b.classList.toggle("text-emerald-300", isPro());
      b.classList.toggle("border-amber-500/50", !isPro() && scansLeft() === 0);
      b.classList.toggle("text-amber-300", !isPro() && scansLeft() === 0);
    });
    $("upgradeLabel").textContent = isPro() ? "PRO ✓" : `Upgrade Pro (${CFG.PRICE_LABEL})`;
    $("upgradeLabelShort").textContent = isPro() ? "PRO ✓" : "Go Pro";
    const mode = liveAI() ? "🟢 Live AI" : "🟡 Instant Demo Mode";
    $("modePill").textContent = mode;
    $("modePillMobile").textContent = mode;
    const n = vault().length;
    $("vaultCount").textContent = n;
    $("vaultCount").classList.toggle("hidden", n === 0);
  }

  // ---------- tabs ----------
  function setTab(tab) {
    state.tab = tab;
    const on = "bg-zinc-800 text-white", off = "text-zinc-400";
    $("tabText").className = `tab-btn rounded-xl px-3 py-2.5 text-sm font-bold ${tab === "text" ? on : off}`;
    $("tabScan").className = `tab-btn rounded-xl px-3 py-2.5 text-sm font-bold ${tab === "scan" ? on : off}`;
    $("tabText").setAttribute("aria-selected", tab === "text");
    $("tabScan").setAttribute("aria-selected", tab === "scan");
    $("panelText").classList.toggle("hidden", tab !== "text");
    $("panelScan").classList.toggle("hidden", tab !== "scan");
    $("hackLabel").textContent = tab === "text" ? "⚡ Hack This Meal" : "⚡ Scan & Find the Best Order";
  }

  // ---------- chips ----------
  const EXAMPLES = [
    "4 slices of bread with Nutella",
    "10 Chicken McNuggets and medium fries",
    "Iced caramel latte and pastry",
    "3 slices of pepperoni pizza",
    "Chicken burrito from Chipotle",
    "Big bowl of mac and cheese",
    "Stack of pancakes with syrup",
    "Bowl of ice cream before bed"
  ];
  function renderChips() {
    const wrap = $("chips");
    EXAMPLES.forEach((ex) => {
      const b = el("button", "shrink-0 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-emerald-500 hover:text-white", ex);
      b.addEventListener("click", () => { $("foodInput").value = ex; runHack(); });
      wrap.appendChild(b);
    });
  }

  // ---------- prefs ----------
  function renderPrefs() {
    const t = $("powderToggle");
    t.setAttribute("aria-checked", state.prefs.noPowder);
    t.classList.toggle("bg-emerald-500", state.prefs.noPowder);
    t.classList.toggle("bg-zinc-700", !state.prefs.noPowder);
    t.querySelector(".knob").style.transform = state.prefs.noPowder ? "translateX(20px)" : "none";
    document.querySelectorAll("#targetPills .pill").forEach((p) => {
      const active = p.dataset.target === state.prefs.target;
      p.className = `pill rounded-full border px-3 py-1.5 text-xs font-bold ${active ? "border-emerald-500 bg-emerald-500/15 text-emerald-300" : "border-zinc-700 text-zinc-300 hover:border-zinc-500"}`;
    });
    $("customMacros").classList.toggle("hidden", state.prefs.target !== "custom");
  }
  function savePrefs() { store.set(K.prefs, state.prefs); renderPrefs(); }

  function targetInfo() {
    const t = state.prefs.target;
    if (t === "u400") return { maxKcal: 400, minProtein: 0, label: "under 400 kcal" };
    if (t === "u600") return { maxKcal: 600, minProtein: 0, label: "under 600 kcal" };
    if (t === "custom") {
      const kc = clamp(parseInt($("customKcal").value, 10) || 500, 150, 2000);
      const pr = clamp(parseInt($("customProtein").value, 10) || 0, 0, 200);
      return { maxKcal: kc, minProtein: pr, label: `under ${kc} kcal with at least ${pr}g protein` };
    }
    return { maxKcal: null, minProtein: 0, label: "maximum protein per calorie (keep it satisfying and realistic)" };
  }
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  // ---------- image handling ----------
  function handleFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { showError("Please choose an image file."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1280;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/jpeg", 0.85);
        state.image = { dataUrl, mime: "image/jpeg", base64: dataUrl.split(",")[1] };
        $("previewImg").src = dataUrl;
        $("previewWrap").classList.remove("hidden");
        $("scanEmpty").classList.add("hidden");
        hideError();
      };
      img.onerror = () => showError("Couldn't read that image. Try a JPG or PNG.");
      img.src = reader.result;
    };
    reader.onerror = () => showError("Couldn't read that image. Try again.");
    reader.readAsDataURL(file);
  }

  // ---------- errors / loading ----------
  function showError(msg) { const e = $("errorBox"); e.textContent = msg; e.classList.remove("hidden"); }
  function hideError() { $("errorBox").classList.add("hidden"); }
  const LOADING_LINES = ["Crunching macros…", "Swapping in the protein…", "Finding hidden calories…", "Writing your cheat code…"];
  let loadingTimer;
  function setBusy(b) {
    state.busy = b;
    $("hackBtn").disabled = b;
    $("loading").classList.toggle("hidden", !b);
    clearInterval(loadingTimer);
    if (b) {
      $("results").classList.add("hidden");
      let i = 0;
      $("loadingText").textContent = LOADING_LINES[0];
      loadingTimer = setInterval(() => { i = (i + 1) % LOADING_LINES.length; $("loadingText").textContent = LOADING_LINES[i]; }, 1400);
    }
  }

  // ---------- main action ----------
  async function runHack() {
    if (state.busy) return;
    hideError();
    const isScan = state.tab === "scan";
    const text = $("foodInput").value.trim();
    if (!isScan && !text) { showError("Type a meal, snack or order first — or tap an example below."); $("foodInput").focus(); return; }
    if (isScan && !state.image) { showError("Take or upload a photo of a menu or meal first."); return; }
    if (state.prefs.target === "custom" && !isPro()) { openPro("Custom macro targets are a Pro feature"); return; }
    if (!isPro() && scansLeft() <= 0) { openPro(`You've used your ${CFG.FREE_SCANS} free hacks`); return; }

    setBusy(true);
    try {
      const input = isScan ? { image: state.image, note: $("scanNote").value.trim() } : { text };
      let result;
      if (apiKey()) result = await geminiHack(input);
      else if (proxyUrl()) {
        try { result = await geminiHack(input); }
        catch (e) { result = await demoHack(input); toast("AI is busy right now — showing a quick estimate"); }
      } else result = await demoHack(input);
      const clean = normalize(result, isScan ? "Scanned menu / meal" : text);
      if (!isPro()) store.set(K.used, scansUsed() + 1);
      state.lastResult = clean;
      renderResult(clean);
      renderBadges();
    } catch (err) {
      showError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  function friendlyError(err) {
    const m = String((err && err.message) || err || "");
    if (/API key not valid|API_KEY_INVALID|401|403/i.test(m)) return "Your Gemini API key was rejected. Open 🔑 AI Setup to fix it, or switch to Demo Mode.";
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return "Gemini free-tier limit reached for now. Wait a minute and try again.";
    if (/abort/i.test(m)) return "The AI took too long to answer. Please try again.";
    if (/Failed to fetch|NetworkError|offline/i.test(m)) return "No connection. Check your internet and try again.";
    if (/SAFETY|blocked/i.test(m)) return "The AI couldn't process that request. Try describing the meal differently.";
    return "Something went wrong generating your hack. Please try again.";
  }

  // ---------- Gemini ----------
  function buildPrompt(input) {
    const t = targetInfo();
    const powderRule = state.prefs.noPowder
      ? "STRICT RULE: Do NOT use or mention protein powder, whey, casein, collagen powder, protein shakes or any supplement. Use only whole-food protein sources (Greek yogurt, cottage cheese, egg whites, eggs, chicken breast, turkey, lean beef, tuna, shrimp, tofu, skyr, high-protein milk, cheese, beans)."
      : "Protein powder is allowed if it genuinely improves the swap, but prefer whole foods when they work.";
    const task = input.image
      ? `The user uploaded a photo. It is either a restaurant menu/menu board or a plated meal/food item.
- If it is a MENU: pick the single best order on that menu for high protein and low calories that still feels like a treat. Set "mode" to "restaurant". "original" = the most typical/popular comparable item a person would order there. "upgrade" = your recommended order (with modifications). "steps" = the exact word-for-word script to say at the counter or type in the app (3 short lines).
- If it is a FOOD/MEAL: identify it and estimate a typical portion as "original". Create a homemade upgrade that tastes similar. Set "mode" to "homemade". "steps" = a 3-step recipe that takes about 5 minutes of hands-on time.
${input.note ? `User's craving/note: "${input.note.slice(0, 120)}"` : ""}`
      : `The user's favorite meal/snack/order: "${input.text.slice(0, 300)}"
- If it names a restaurant or fast-food chain or a drive-thru/coffee order, prefer "mode":"restaurant" with an exact word-for-word ordering script (3 short lines) using real items/modifications that place actually offers. If no good order exists there, use "homemade".
- Otherwise use "mode":"homemade" with a 3-step recipe that takes about 5 minutes of hands-on time and tastes like the original.`;
    return `You are MenuHack AI, a registered-dietitian-level nutrition coach and chef who creates "cheat code" food swaps: same craving, more protein, fewer calories.

${task}

TARGET for the upgrade: ${t.label}.
${powderRule}

Rules:
- Use realistic, conservative nutrition estimates for typical US portions. Integers only.
- Calories must roughly equal protein*4 + carbs*4 + fat*9 (within 10%).
- The upgrade must keep the flavor/vibe of the original. Name it in a fun, appetizing way.
- Each step is one concise sentence, with exact amounts.
- "tip" = one short extra hack (max 20 words).

Respond with ONLY this JSON (no markdown):
{"mode":"homemade"|"restaurant","original":{"name":string,"calories":int,"protein":int,"carbs":int,"fat":int},"upgrade":{"name":string,"calories":int,"protein":int,"carbs":int,"fat":int},"steps":[string,string,string],"tip":string}`;
  }

  async function callGemini(prompt, image) {
    const model = encodeURIComponent(CFG.GEMINI_MODEL || "gemini-flash-latest");
    const useOwnKey = !!apiKey();
    const url = useOwnKey ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent` : proxyUrl();
    const headers = { "Content-Type": "application/json" };
    if (useOwnKey) headers["x-goog-api-key"] = apiKey();
    const parts = [{ text: prompt }];
    if (image) parts.push({ inline_data: { mime_type: image.mime, data: image.base64 } });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    const res = await fetch(url, {
      method: "POST",
      signal: ctrl.signal,
      headers,
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json" }
      })
    });
    clearTimeout(timer);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data.error && data.error.message) || `HTTP ${res.status}`);
    const cand = data.candidates && data.candidates[0];
    if (!cand) throw new Error((data.promptFeedback && data.promptFeedback.blockReason) || "blocked");
    const txt = ((cand.content && cand.content.parts) || []).map((p) => p.text || "").join("");
    return parseJSON(txt);
  }

  function parseJSON(txt) {
    const s = String(txt || "").replace(/```json|```/gi, "").trim();
    try { return JSON.parse(s); } catch { /* fall through */ }
    const a = s.indexOf("{"), b = s.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(s.slice(a, b + 1));
    throw new Error("Bad JSON from AI");
  }

  const POWDER_RE = /protein powder|whey|casein|collagen|protein shake|scoop of protein|protein scoop/i;

  async function geminiHack(input) {
    const prompt = buildPrompt(input);
    let out = await callGemini(prompt, input.image);
    if (state.prefs.noPowder && POWDER_RE.test(JSON.stringify(out.upgrade) + JSON.stringify(out.steps) + (out.tip || ""))) {
      out = await callGemini(prompt + "\n\nYOUR PREVIOUS ANSWER USED PROTEIN POWDER. That is forbidden. Redo it with whole foods only.", input.image);
      if (POWDER_RE.test(JSON.stringify(out.upgrade) + JSON.stringify(out.steps))) {
        throw new Error("The AI kept suggesting protein powder. Please try again.");
      }
    }
    return out;
  }

  // ---------- normalize ----------
  function macro(o) {
    o = o || {};
    const n = (v) => Math.max(0, Math.round(Number(v) || 0));
    return { name: String(o.name || "").slice(0, 120), calories: n(o.calories), protein: n(o.protein), carbs: n(o.carbs), fat: n(o.fat) };
  }
  function normalize(r, fallbackName) {
    r = r || {};
    const original = macro(r.original);
    if (!original.name) original.name = fallbackName;
    const upgrade = macro(r.upgrade);
    if (!upgrade.name) upgrade.name = "High-Protein Upgrade";
    const steps = (Array.isArray(r.steps) ? r.steps : []).map((s) => String(s).slice(0, 300)).filter(Boolean).slice(0, 5);
    return {
      id: "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      mode: r.mode === "restaurant" ? "restaurant" : "homemade",
      original, upgrade, steps,
      tip: String(r.tip || "").slice(0, 200),
      noPowder: state.prefs.noPowder,
      createdAt: Date.now()
    };
  }

  // ---------- DEMO MODE ----------
  const DEMO = [
    { re: /nutella|chocolate spread|hazelnut/i, mode: "homemade",
      original: { name: "4 slices of bread with Nutella", calories: 620, protein: 14, carbs: 92, fat: 22 },
      upgrade: { name: "Choco-Hazelnut Cheesecake Toast", calories: 390, protein: 34, carbs: 44, fat: 9 },
      steps: ["Toast 4 slices of light high-fiber bread (about 45 kcal each).", "Whisk 170g 0% Greek yogurt with 1 tbsp unsweetened cocoa, 1 tsp honey and 1 tsp hazelnut butter until silky.", "Spread it thick on the toast and top with a few sliced strawberries."],
      tip: "Chill the spread for 10 minutes and it sets up like chocolate cheesecake." },
    { re: /nugget|mcnugget|chicken tender|chicken strip|popcorn chicken/i, mode: "homemade",
      original: { name: "10 Chicken McNuggets + medium fries", calories: 730, protein: 28, carbs: 69, fat: 39 },
      upgrade: { name: "Air-Fryer Crispy Nuggets & Wedges", calories: 480, protein: 52, carbs: 48, fat: 9 },
      steps: ["Cube 200g chicken breast, toss with 1 egg white, then coat in 25g panko mixed with garlic powder, paprika and salt.", "Cut 150g potato into thin wedges and mist both with cooking spray.", "Air fry at 400°F / 200°C for 12–14 min, shaking once; dip in a mix of 50g Greek yogurt and 1 tbsp BBQ sauce."],
      tip: "Crushed cornflakes in place of panko give that exact fast-food crunch." },
    { re: /latte|frappuccino|caramel|mocha|coffee|pastry|croissant|muffin/i, mode: "restaurant",
      original: { name: "Medium iced caramel latte + croissant", calories: 530, protein: 15, carbs: 65, fat: 24 },
      upgrade: { name: "Skinny Caramel Latte + Egg Bites", calories: 320, protein: 28, carbs: 26, fat: 12 },
      steps: ["\"Can I get a medium iced latte with nonfat milk and one pump of sugar-free caramel, please?\"", "\"Could you add a light caramel drizzle on top?\"", "\"And instead of the croissant, I'll take the egg white bites (or an egg & cheese protein box).\""],
      tip: "Ask for an extra shot instead of extra syrup for more flavor, zero added sugar." },
    { re: /pizza|pepperoni/i, mode: "homemade",
      original: { name: "3 slices of pepperoni pizza", calories: 900, protein: 36, carbs: 96, fat: 39 },
      upgrade: { name: "Crispy High-Protein Tortilla Pizzas", calories: 480, protein: 46, carbs: 40, fat: 15 },
      steps: ["Lay 2 high-protein low-carb tortillas on a tray and spread 3 tbsp pizza sauce across them.", "Top with 60g part-skim mozzarella, 40g turkey pepperoni and a pinch of oregano.", "Bake or air fry at 400°F / 200°C for 5–6 min until bubbling and crisp."],
      tip: "Blot turkey pepperoni and add chili flakes — you won't miss the regular kind." },
    { re: /burrito|chipotle/i, mode: "restaurant",
      original: { name: "Chicken burrito (rice, cheese, sour cream)", calories: 1050, protein: 55, carbs: 115, fat: 38 },
      upgrade: { name: "Double-Chicken Fajita Bowl", calories: 560, protein: 64, carbs: 52, fat: 11 },
      steps: ["\"Can I get a burrito bowl with double chicken and light white rice?\"", "\"Add black beans, fajita veggies, lettuce and both the tomato and green salsa.\"", "\"No cheese or sour cream, please — and a side of the hot salsa.\""],
      tip: "Ask for the tortilla on the side and make one mini taco for the full burrito feel." },
    { re: /mac.*cheese|mac n|macaroni|pasta|alfredo/i, mode: "homemade",
      original: { name: "Big bowl of mac and cheese", calories: 760, protein: 22, carbs: 96, fat: 32 },
      upgrade: { name: "Creamy Cottage Cheese Mac", calories: 520, protein: 44, carbs: 54, fat: 14 },
      steps: ["Cook 75g dry chickpea or protein pasta and save a splash of pasta water.", "Blend 150g low-fat cottage cheese with 30g sharp cheddar, a pinch of mustard powder and garlic powder until smooth.", "Toss the hot pasta with the sauce and a little pasta water until glossy; top with black pepper."],
      tip: "Sharp cheddar gives more flavor per calorie than mild — a little goes far." },
    { re: /pancake|waffle|french toast|syrup/i, mode: "homemade",
      original: { name: "Stack of 3 pancakes with butter & syrup", calories: 900, protein: 16, carbs: 150, fat: 26 },
      upgrade: { name: "Fluffy Cottage Cheese Pancakes", calories: 420, protein: 40, carbs: 45, fat: 9 },
      steps: ["Blend 1 egg, 3 egg whites, 120g cottage cheese, 40g oats and 1/2 tsp baking powder until smooth.", "Cook small pancakes in a non-stick pan with cooking spray, 1–2 min per side.", "Stack with 80g berries and 1 tbsp maple syrup."],
      tip: "Let the batter rest 2 minutes — the oats thicken it for extra fluffy pancakes." },
    { re: /ice cream|gelato|milkshake|dessert|froyo/i, mode: "homemade",
      original: { name: "Big bowl of ice cream", calories: 560, protein: 9, carbs: 60, fat: 32 },
      upgrade: { name: "Vanilla Berry 'Nice Cream'", calories: 260, protein: 26, carbs: 36, fat: 1 },
      steps: ["Blend 250g frozen 0% Greek yogurt cubes (or very cold yogurt) with 100g frozen berries.", "Add 1 tbsp honey and 1/2 tsp vanilla, pulsing until thick and scoopable.", "Freeze 5 minutes, then top with a crushed graham cracker square."],
      tip: "Freeze yogurt in an ice-cube tray ahead of time for real soft-serve texture." },
    { re: /burger|cheeseburger|whopper|big mac|fries/i, mode: "homemade",
      original: { name: "Cheeseburger + fries combo", calories: 1050, protein: 40, carbs: 105, fat: 52 },
      upgrade: { name: "Smash Burger & Air-Fryer Fries", calories: 560, protein: 48, carbs: 50, fat: 17 },
      steps: ["Smash 150g 93% lean beef thin on a very hot pan, season, and cook 2 min per side with 1 slice light cheese.", "Air fry 120g potato matchsticks with cooking spray at 400°F / 200°C for 12 min.", "Serve on a light bun with pickles, onion and a sauce of Greek yogurt, ketchup and mustard."],
      tip: "Smashing thin creates a crispy crust — maximum flavor, no extra fat needed." }
  ];

  function demoHack(input) {
    return new Promise((resolve) => {
      setTimeout(() => {
        let base;
        if (input.image) {
          const d = DEMO.find((x) => x.re.test("burrito"));
          base = JSON.parse(JSON.stringify({ ...d, re: undefined }));
          base.original.name = "Typical order on this menu (demo)";
          base.upgrade.name = "Best Order on This Menu: " + base.upgrade.name;
          base.tip = "Demo Mode result. Add a free Gemini key in 🔑 AI Setup to read your actual photo.";
        } else {
          const d = DEMO.find((x) => x.re.test(input.text));
          if (d) base = JSON.parse(JSON.stringify({ ...d, re: undefined }));
          else base = genericDemo(input.text);
        }
        resolve(applyTarget(base));
      }, 900);
    });
  }

  function genericDemo(text) {
    const name = text.length > 60 ? text.slice(0, 57) + "…" : text;
    return {
      mode: "homemade",
      original: { name, calories: 750, protein: 24, carbs: 82, fat: 35 },
      upgrade: { name: "High-Protein Remix of Your Favorite", calories: 480, protein: 45, carbs: 48, fat: 12 },
      steps: [
        "Swap the main protein for a lean version (chicken breast, 93% lean beef, egg whites or tuna) and double the portion.",
        "Replace creamy sauces, mayo or sour cream with seasoned 0% Greek yogurt or blended cottage cheese.",
        "Halve the starch (bread, rice, pasta, fries) and bulk the plate with crunchy veggies or a high-fiber swap."
      ],
      tip: proxyUrl() ? "Quick estimate — try again in a minute for an exact, meal-specific AI hack." : "Demo Mode estimate. Add a free Gemini key in 🔑 AI Setup for an exact, meal-specific hack."
    };
  }

  function applyTarget(r) {
    const t = targetInfo();
    if (t.maxKcal && r.upgrade.calories > t.maxKcal) {
      const f = (t.maxKcal - 10) / r.upgrade.calories;
      ["calories", "protein", "carbs", "fat"].forEach((k) => { r.upgrade[k] = Math.round(r.upgrade[k] * f); });
      r.steps = r.steps.slice();
      r.steps.push(`Portion trimmed to about ${Math.round(f * 100)}% to hit your ${t.maxKcal} kcal target.`);
    }
    return r;
  }

  // ---------- results ----------
  function macroCard(m, kind) {
    const isUp = kind === "up";
    const card = el("div", `rounded-2xl border p-3.5 ${isUp ? "border-emerald-500/50 bg-emerald-500/[.07]" : "border-amber-500/40 bg-gradient-to-b from-red-500/[.08] to-amber-500/[.05]"}`);
    card.appendChild(el("div", `text-[10px] font-extrabold uppercase tracking-widest ${isUp ? "text-emerald-400" : "text-amber-400"}`, isUp ? "✅ Upgraded Swap" : "⚠️ Original"));
    card.appendChild(el("div", "mt-1 min-h-[2.5rem] text-sm font-bold leading-snug text-white", m.name));
    const kc = el("div", "mt-2 flex items-baseline gap-1");
    kc.appendChild(el("span", `text-3xl font-black ${isUp ? "text-emerald-300" : "text-amber-200"}`, m.calories));
    kc.appendChild(el("span", "text-xs text-zinc-400", "kcal"));
    card.appendChild(kc);
    const grid = el("div", "mt-2 grid grid-cols-3 gap-1 text-center");
    [["Protein", m.protein], ["Carbs", m.carbs], ["Fat", m.fat]].forEach(([l, v]) => {
      const c = el("div", `rounded-lg py-1.5 ${l === "Protein" ? (isUp ? "bg-emerald-500/20" : "bg-amber-500/15") : "bg-zinc-900/70"}`);
      c.appendChild(el("div", "text-sm font-extrabold text-white", v + "g"));
      c.appendChild(el("div", "text-[10px] text-zinc-400", l));
      grid.appendChild(c);
    });
    card.appendChild(grid);
    return card;
  }

  function savingsText(r) {
    const saved = r.original.calories - r.upgrade.calories;
    const added = r.upgrade.protein - r.original.protein;
    const a = saved > 0 ? `Saves ${saved} Calories` : (saved < 0 ? `+${-saved} Calories` : "Same Calories");
    const b = added > 0 ? `Adds +${added}g Protein!` : (added < 0 ? `${added}g Protein` : "Same Protein");
    return `${a} & ${b}`;
  }

  function renderResult(r, container, compact) {
    const root = container || $("results");
    root.innerHTML = "";
    const wrap = el("div", "fade-in");

    const badge = el("div", "mb-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-lime-400 px-4 py-3 text-center text-base font-black text-zinc-950 shadow-lg shadow-emerald-500/20", "🔥 " + savingsText(r));
    wrap.appendChild(badge);

    const grid = el("div", "grid grid-cols-2 gap-3");
    grid.appendChild(macroCard(r.original, "orig"));
    grid.appendChild(macroCard(r.upgrade, "up"));
    wrap.appendChild(grid);

    const stepsBox = el("div", "mt-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4");
    const isR = r.mode === "restaurant";
    stepsBox.appendChild(el("div", "text-xs font-extrabold uppercase tracking-widest text-zinc-400", isR ? "🗣️ Exact Order Script" : "⏱️ 3-Step, 5-Minute Recipe"));
    const ol = el("ol", "mt-3 space-y-2.5");
    r.steps.forEach((s, i) => {
      const li = el("li", "flex gap-3 text-sm leading-relaxed text-zinc-200");
      li.appendChild(el("span", "grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-xs font-black text-emerald-300", i + 1));
      li.appendChild(el("span", isR ? "italic" : "", s));
      ol.appendChild(li);
    });
    stepsBox.appendChild(ol);
    if (r.tip) {
      const tip = el("div", "mt-3 rounded-xl bg-zinc-950 px-3 py-2 text-xs text-zinc-300");
      tip.appendChild(el("b", "text-emerald-400", "Pro tip: "));
      tip.appendChild(document.createTextNode(r.tip));
      stepsBox.appendChild(tip);
    }
    if (r.noPowder) stepsBox.appendChild(el("div", "mt-2 text-[11px] text-zinc-500", "🥚 Whole-food protein only — no protein powder."));
    wrap.appendChild(stepsBox);

    if (!compact) {
      const actions = el("div", "mt-3 grid grid-cols-2 gap-2");
      const saveBtn = el("button", "rounded-xl bg-zinc-100 px-3 py-3 text-sm font-extrabold text-zinc-950 hover:bg-white", "🔐 Save Hack");
      const inVault = vault().some((v) => v.id === r.id);
      if (inVault) { saveBtn.textContent = "✓ Saved to Vault"; saveBtn.disabled = true; saveBtn.classList.add("opacity-70"); }
      saveBtn.addEventListener("click", () => saveHack(r, saveBtn));
      const shareBtn = el("button", "rounded-xl border border-zinc-700 px-3 py-3 text-sm font-bold text-zinc-200 hover:bg-zinc-800", "📤 Share / Copy");
      shareBtn.addEventListener("click", () => shareHack(r));
      actions.appendChild(saveBtn);
      actions.appendChild(shareBtn);
      wrap.appendChild(actions);
      if (!isPro()) {
        const left = scansLeft();
        const nudge = el("p", "mt-3 text-center text-xs text-zinc-400", left > 0 ? `${left} free hack${left === 1 ? "" : "s"} left. ` : "That was your last free hack. ");
        const link = el("button", "font-bold text-emerald-400 underline", "Go unlimited →");
        link.addEventListener("click", () => openPro("Go unlimited"));
        nudge.appendChild(link);
        wrap.appendChild(nudge);
      }
    }
    root.appendChild(wrap);
    root.classList.remove("hidden");
    if (!container) root.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function hackAsText(r) {
    return `MenuHack AI cheat code 🔥\n${r.original.name} (${r.original.calories} kcal, ${r.original.protein}g P)\n➡️ ${r.upgrade.name} (${r.upgrade.calories} kcal, ${r.upgrade.protein}g P)\n${savingsText(r)}\n\n` +
      r.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") + (r.tip ? `\n\nTip: ${r.tip}` : "") + `\n\n${location.origin}${location.pathname}`;
  }
  async function shareHack(r) {
    const text = hackAsText(r);
    if (navigator.share) {
      try { await navigator.share({ title: "MenuHack AI", text }); return; } catch { /* user cancelled — fall back to copy */ }
    }
    try { await navigator.clipboard.writeText(text); toast("Copied to clipboard"); }
    catch { toast("Couldn't copy — long-press to select instead"); }
  }

  // ---------- vault ----------
  function saveHack(r, btn) {
    const v = vault();
    if (v.some((x) => x.id === r.id)) return;
    if (!isPro() && v.length >= FREE_VAULT_LIMIT) { openPro(`Free vault holds ${FREE_VAULT_LIMIT} hacks`); return; }
    v.unshift(r);
    store.set(K.vault, v);
    if (btn) { btn.textContent = "✓ Saved to Vault"; btn.disabled = true; btn.classList.add("opacity-70"); }
    renderBadges();
    toast("Saved to your Cheat-Code Vault");
  }
  function renderVault() {
    const list = $("vaultList");
    list.innerHTML = "";
    const v = vault();
    $("vaultLimit").textContent = isPro() ? `${v.length} saved · Unlimited (Pro)` : `${v.length}/${FREE_VAULT_LIMIT} saved on Free · Pro = unlimited`;
    if (!v.length) {
      const empty = el("div", "rounded-2xl border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-400");
      empty.appendChild(el("div", "text-3xl mb-2", "🗝️"));
      empty.appendChild(el("p", "", "No saved hacks yet. Tap “Save Hack” on any result to keep it here."));
      list.appendChild(empty);
      return;
    }
    v.forEach((r) => {
      const item = el("div", "rounded-2xl border border-zinc-800 bg-zinc-900 p-3");
      const top = el("button", "w-full text-left");
      top.appendChild(el("div", "text-sm font-bold text-white", r.upgrade.name));
      top.appendChild(el("div", "text-xs text-zinc-400", `${r.upgrade.calories} kcal · ${r.upgrade.protein}g protein · from “${r.original.name}”`));
      top.appendChild(el("div", "mt-1 text-[11px] font-bold text-emerald-400", savingsText(r)));
      const detail = el("div", "hidden mt-3");
      top.addEventListener("click", () => {
        if (detail.classList.contains("hidden")) { renderResult(r, detail, true); detail.classList.remove("hidden"); }
        else detail.classList.add("hidden");
      });
      const row = el("div", "mt-2 flex gap-2");
      const share = el("button", "rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold text-zinc-300 hover:bg-zinc-800", "Share");
      share.addEventListener("click", () => shareHack(r));
      const del = el("button", "rounded-lg border border-zinc-700 px-2.5 py-1 text-xs font-bold text-red-300 hover:bg-red-500/10", "Remove");
      del.addEventListener("click", () => {
        store.set(K.vault, vault().filter((x) => x.id !== r.id));
        renderVault(); renderBadges();
      });
      row.appendChild(share); row.appendChild(del);
      item.appendChild(top); item.appendChild(row); item.appendChild(detail);
      list.appendChild(item);
    });
  }
  function openVault() {
    renderVault();
    $("vaultOverlay").classList.remove("hidden");
    $("vaultDrawer").classList.remove("translate-x-full");
  }
  function closeVault() {
    $("vaultOverlay").classList.add("hidden");
    $("vaultDrawer").classList.add("translate-x-full");
  }

  // ---------- modals ----------
  function openModal(id) { const m = $(id); m.classList.remove("hidden"); m.classList.add("flex"); }
  function closeModal(id) { const m = $(id); m.classList.add("hidden"); m.classList.remove("flex"); }

  function openPro(kicker) {
    if (isPro()) { toast("You're already Pro ⚡"); return; }
    $("proKicker").textContent = kicker || "Upgrade to Pro";
    $("proPrice").textContent = (CFG.PRICE_LABEL.match(/\$[\d.,]+/) || ["$9.99"])[0];
    $("codeStatus").textContent = "";
    renderPayPal();
    openModal("proModal");
  }

  // ---------- PayPal ----------
  let paypalLoaded = null;
  function loadPayPalSdk(query) {
    if (paypalLoaded) return paypalLoaded;
    paypalLoaded = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `https://www.paypal.com/sdk/js?${query}`;
      s.onload = () => resolve(window.paypal);
      s.onerror = () => { paypalLoaded = null; reject(new Error("PayPal failed to load")); };
      document.head.appendChild(s);
    });
    return paypalLoaded;
  }

  function supportLine() {
    return CFG.SUPPORT_EMAIL ? ` Your unlock code arrives at the email on your PayPal account within a few hours — questions: ${CFG.SUPPORT_EMAIL}.` : " Your unlock code is sent to the email on your PayPal account after payment.";
  }

  function renderPayPal() {
    const area = $("paypalArea");
    if (area.dataset.rendered) return;
    area.innerHTML = "";
    const id = encodeURIComponent(CFG.PAYPAL_CLIENT_ID || "");

    if (CFG.PAYPAL_CLIENT_ID && CFG.PAYPAL_PLAN_ID) {
      const box = el("div", "rounded-2xl bg-white p-3");
      box.id = "paypal-sub";
      area.appendChild(box);
      area.appendChild(el("p", "mt-2 text-center text-[11px] text-zinc-500", "Secure checkout by PayPal · Pro unlocks instantly after approval"));
      loadPayPalSdk(`client-id=${id}&vault=true&intent=subscription`).then((pp) => {
        pp.Buttons({
          style: { shape: "pill", color: "gold", layout: "vertical", label: "subscribe" },
          createSubscription: (data, actions) => actions.subscription.create({ plan_id: CFG.PAYPAL_PLAN_ID }),
          onApprove: (data) => { unlockPro("paypal:" + (data.subscriptionID || "sub")); },
          onError: () => { toast("PayPal error — please try again"); }
        }).render("#paypal-sub");
        area.dataset.rendered = "1";
      }).catch(() => { box.replaceWith(el("p", "text-sm text-red-300", "PayPal couldn't load. Check your connection and reopen this window.")); });
      return;
    }

    if (CFG.PAYPAL_CLIENT_ID && CFG.PAYPAL_HOSTED_BUTTON_ID) {
      const box = el("div", "rounded-2xl bg-white p-3");
      box.id = "paypal-hosted";
      area.appendChild(box);
      area.appendChild(el("p", "mt-2 text-center text-[11px] text-zinc-500", "Secure checkout by PayPal." + supportLine()));
      loadPayPalSdk(`client-id=${id}&components=hosted-buttons&disable-funding=venmo&currency=USD`).then((pp) => {
        pp.HostedButtons({ hostedButtonId: CFG.PAYPAL_HOSTED_BUTTON_ID }).render("#paypal-hosted");
        area.dataset.rendered = "1";
      }).catch(() => { box.replaceWith(el("p", "text-sm text-red-300", "PayPal couldn't load. Check your connection and reopen this window.")); });
      return;
    }

    if (CFG.PAYPAL_ME_LINK) {
      const amount = ((CFG.PRICE_LABEL.match(/[\d.]+/) || ["9.99"])[0]);
      const href = CFG.PAYPAL_ME_LINK.replace(/\/+$/, "") + "/" + amount + "USD";
      const a = el("a", "block w-full rounded-2xl bg-[#ffc439] px-4 py-3.5 text-center text-base font-black text-[#003087] hover:brightness-105", "Pay with PayPal");
      a.href = href; a.target = "_blank"; a.rel = "noopener";
      area.appendChild(a);
      area.appendChild(el("p", "mt-2 text-center text-[11px] text-zinc-500", `Monthly ${CFG.PRICE_LABEL}.` + supportLine()));
      area.dataset.rendered = "1";
      return;
    }

    area.appendChild(el("div", "rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-center text-sm text-zinc-300", "Pro checkout is opening soon. Have an unlock code? Enter it below."));
    area.dataset.rendered = "1";
  }

  async function sha256(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function redeem() {
    const code = $("codeInput").value.trim().toUpperCase();
    const status = $("codeStatus");
    if (!code) { status.textContent = "Enter your code first."; return; }
    if (!window.crypto || !crypto.subtle) { status.textContent = "Open the app over https to verify codes."; return; }
    const h = await sha256(code);
    if ((CFG.PRO_CODE_HASHES || []).map((x) => String(x).toLowerCase()).includes(h)) unlockPro("code");
    else { status.textContent = "That code isn't valid. Check for typos and try again."; status.className = "mt-2 text-xs text-red-300"; }
  }
  function unlockPro(source) {
    store.set(K.pro, { source, at: Date.now() });
    closeModal("proModal");
    renderBadges();
    toast("⚡ Pro unlocked — unlimited hacks!");
    if (state.lastResult) renderResult(state.lastResult);
  }

  // ---------- API key ----------
  function openKeyModal() {
    $("apiKeyInput").value = apiKey();
    $("keyStatus").textContent = apiKey() ? "Using your own key." : (proxyUrl() ? "Live AI is already on for everyone — a personal key is optional." : "Currently in Instant Demo Mode.");
    $("keyStatus").className = "mt-2 text-xs text-zinc-400";
    openModal("keyModal");
  }
  async function saveKey() {
    const k = $("apiKeyInput").value.trim();
    const st = $("keyStatus");
    if (!k) { st.textContent = "Paste your key first."; return; }
    st.textContent = "Testing key…"; st.className = "mt-2 text-xs text-zinc-400";
    try {
      const model = encodeURIComponent(CFG.GEMINI_MODEL || "gemini-flash-latest");
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}`, { headers: { "x-goog-api-key": k } });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error((d.error && d.error.message) || `HTTP ${res.status}`);
      }
      store.set(K.key, k);
      st.textContent = "✅ Key works. Live AI is on."; st.className = "mt-2 text-xs text-emerald-300";
      renderBadges();
      setTimeout(() => closeModal("keyModal"), 700);
    } catch (e) {
      st.textContent = "❌ " + friendlyError(e); st.className = "mt-2 text-xs text-red-300";
    }
  }
  function clearKey() {
    store.del(K.key);
    $("apiKeyInput").value = "";
    renderBadges();
    closeModal("keyModal");
    toast(proxyUrl() ? "Using MenuHack's built-in AI" : "Instant Demo Mode on");
  }

  // ---------- wire up ----------
  function init() {
    $("year").textContent = new Date().getFullYear();
    renderChips(); renderPrefs(); renderBadges(); setTab("text");

    $("tabText").addEventListener("click", () => setTab("text"));
    $("tabScan").addEventListener("click", () => setTab("scan"));
    $("hackBtn").addEventListener("click", runHack);
    $("foodInput").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); runHack(); } });

    $("cameraBtn").addEventListener("click", () => $("fileInput").click());
    $("galleryBtn").addEventListener("click", () => $("fileInputGallery").click());
    $("fileInput").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
    $("fileInputGallery").addEventListener("change", (e) => { handleFile(e.target.files[0]); e.target.value = ""; });
    const dz = $("dropZone");
    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("border-emerald-500"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("border-emerald-500"));
    dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("border-emerald-500"); handleFile(e.dataTransfer.files[0]); });

    $("powderToggle").addEventListener("click", () => { state.prefs.noPowder = !state.prefs.noPowder; savePrefs(); });
    document.querySelectorAll("#targetPills .pill").forEach((p) => p.addEventListener("click", () => {
      if (p.dataset.target === "custom" && !isPro()) { openPro("Custom macro targets are a Pro feature"); return; }
      state.prefs.target = p.dataset.target; savePrefs();
    }));

    $("upgradeBtn").addEventListener("click", () => openPro("Upgrade to Pro"));
    $("footerCode").addEventListener("click", () => openPro("Redeem your unlock code"));
    $("redeemBtn").addEventListener("click", redeem);
    $("codeInput").addEventListener("keydown", (e) => { if (e.key === "Enter") redeem(); });

    $("settingsBtn").addEventListener("click", openKeyModal);
    $("footerKey").addEventListener("click", openKeyModal);
    $("saveKeyBtn").addEventListener("click", saveKey);
    $("clearKeyBtn").addEventListener("click", clearKey);

    $("vaultBtn").addEventListener("click", openVault);
    $("vaultClose").addEventListener("click", closeVault);
    $("vaultOverlay").addEventListener("click", closeVault);

    document.querySelectorAll(".modal").forEach((m) => {
      m.addEventListener("click", (e) => { if (e.target === m) closeModal(m.id); });
      m.querySelectorAll(".close-modal").forEach((b) => b.addEventListener("click", () => closeModal(m.id)));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closeModal("keyModal"); closeModal("proModal"); closeVault(); }
    });

    if ("serviceWorker" in navigator && location.protocol === "https:") {
      navigator.serviceWorker.register("sw.js").catch(() => { /* offline support unavailable */ });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
