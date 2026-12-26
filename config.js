/* =========================================================================
   MenuHack AI — owner settings
   Edit this file only. Everything else works as-is.
   ========================================================================= */
window.MENUHACK_CONFIG = {
  // Free scans every visitor gets before the Pro paywall appears.
  FREE_SCANS: 3,

  // Price shown on the Upgrade button and Pro modal.
  PRICE_LABEL: "$9.99/mo",

  // Gemini model. "gemini-flash-latest" always points to Google's newest Flash model.
  GEMINI_MODEL: "gemini-flash-latest",

  // Live AI for every visitor through your private Cloudflare Worker (key stays secret there).
  AI_PROXY_URL: "https://menuhack-ai.ascendai-agency.workers.dev",

  // ---- PAYPAL (fill ONE of the 3 options below) ----------------------------
  // OPTION A (best — auto-unlocks Pro the moment the subscription is approved):
  //   PayPal Developer Dashboard > Apps & Credentials > Live > your app > Client ID
  //   PayPal Business > Pay & Get Paid > Subscriptions > your plan > Plan ID (starts with "P-")
  PAYPAL_CLIENT_ID: "BAAzmam833uEoBB7x3JqAP8_7cY3Ozws8sXE9aPxDzeyEx5BkuLLrpfBZdWbSgIRAT-ExxyLl1Zi7wFJtc",
  PAYPAL_PLAN_ID: "P-7R897251PB805705PNMXRYVY",

  // OPTION B: PayPal Hosted "Subscribe/Buy" button (needs PAYPAL_CLIENT_ID too).
  //   PayPal Business > Pay & Get Paid > PayPal Buttons > your button > Hosted Button ID
  PAYPAL_HOSTED_BUTTON_ID: "",

  // OPTION C (simplest): your PayPal.me link, e.g. "https://paypal.me/yourname"
  PAYPAL_ME_LINK: "",

  // Shown in the Pro modal so buyers from Option B/C know where to get their unlock code.
  SUPPORT_EMAIL: "",

  // ---- PRO UNLOCK CODES ------------------------------------------------------
  // SHA-256 hashes of valid unlock codes (codes are case-insensitive).
  // Default code included: MENUHACK-PRO-2027  -> change it before launch (see README).
  PRO_CODE_HASHES: [
    "a19b819435006a2f2dfbb52fbb1b60cdc4860d7cbb90a956e60a6779c3fcee62"
  ]
};
