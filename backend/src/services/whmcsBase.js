/**
 * whmcsBase.js
 *
 * Factory for WHMCS "add product → confproduct → checkout (custtype=new) → poll inbox"
 * free trial services (shared by IPTV Trex Official, 8K IPTV, V12 IPTV, etc.).
 *
 * Flow:
 *   1. GET  <productPath>        → add trial product to cart (i=0)
 *   2. POST /cart.php            → configure product (ajax)
 *   3. GET  /cart.php?a=checkout → extract live CSRF token
 *   4. POST /cart.php?a=checkout → register & place order as new customer (302 → a=complete)
 *   5. Poll inbox                → extract M3U links from credentials email
 *
 * Exports:
 *   whmcsTrialService(config) — returns a service object { meta, execute } for the registry
 *
 * Config fields:
 *   id, name, group      — service metadata
 *   base                 — WHMCS base URL (e.g. "https://iptvtrex.co/members")
 *   productPath          — free-trial store path appended to `base`
 *   filterText           — inbox filter passed to waitForEmailAndExtractPlaylists
 *   trialHours           — fixed-hour expiry (default 24)
 *   confProductFields    — extra fields merged into the confproduct POST (optional)
 */

import { buildResult, generateUsername } from "../parsing/generators.js";
import { extractInputValue, plainText } from "../parsing/extractors.js";
import { createJar, get, post } from "../http/cookieClient.js";

// ── Config ────────────────────────────────────────────────────────────────────

const DEFAULT_PASSWORD = "123456789";
const OPTS = { timeout: 90_000 };

// ── Helpers ───────────────────────────────────────────────────────────────────

// Extracts WHMCS CSRF token from inline JS or hidden input.
const extractToken = (html) =>
  html?.match(/csrfToken\s*=\s*'([a-f0-9]+)'/)?.[1] ??
  extractInputValue(html ?? "", "token");

// Throws if WHMCS returned a visible validation or alert-danger banner.
function assertNoWhmcsErrors(html, tag) {
  const match =
    html?.match(
      /(?:Please correct the following errors|The following errors occurred)[^<]*<ul[^>]*>([\s\S]*?)<\/ul>/i,
    ) ??
    html?.match(
      /<div[^>]*class="(?![^"]*(?:w-hidden|d-none|hidden))[^"]*alert-danger[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    );
  if (match)
    throw new Error(`[${tag}] Checkout rejected: ${plainText(match[1])}`);
}

// Builds the WHMCS new-customer checkout form payload.
const checkoutPayload = (token, username, email) => ({
  token,
  submit: "true",
  custtype: "new",
  firstname: username,
  lastname: username,
  email,
  "country-calling-code-phonenumber": "256",
  phonenumber: "123456789",
  address1: username,
  city: username,
  state: username,
  postcode: "4445",
  country: "UG",
  password: DEFAULT_PASSWORD,
  password2: DEFAULT_PASSWORD,
  marketingoptin: "1",
  applycredit: "1",
  paymentmethod: "mailin",
  ccinfo: "new",
});

// ── Factory ───────────────────────────────────────────────────────────────────

export function whmcsTrialService({
  id,
  name,
  group,
  base,
  productPath,
  filterText,
  trialHours = 24,
  confProductFields = {},
}) {
  const PRODUCT_URL = `${base}${productPath}`;
  const CART_URL = `${base}/cart.php`;
  const CHECKOUT_URL = `${CART_URL}?a=checkout`;

  return {
    meta: { id, name, description: `${trialHours} Hours`, group },

    async execute({
      provider,
      credentialStore,
      email,
      inboxSeenIds = new Set(),
      log = () => {},
    }) {
      const jar = createJar();
      const username = generateUsername();

      // Step 1: Visit product URL to populate cart item i=0
      log(`[${name}] 🛒 Adding free trial product to cart...`);
      const prod = await get(PRODUCT_URL, jar, OPTS);
      log(`[${name}] Product → ${prod.status} ${prod.finalUrl}`);

      // Step 2: Configure product in cart
      log(`[${name}] 📦 Configuring product in cart...`);
      const conf = await post(
        CART_URL,
        jar,
        {
          ajax: "1",
          a: "confproduct",
          configure: "true",
          i: "0",
          ...confProductFields,
        },
        PRODUCT_URL,
        { ...OPTS, extraHeaders: { "X-Requested-With": "XMLHttpRequest" } },
      );
      log(`[${name}] confproduct → HTTP ${conf.status}`);

      // Step 3: Load checkout page and extract live CSRF token
      log(`[${name}] 📋 Loading checkout page...`);
      const checkout = await get(CHECKOUT_URL, jar, OPTS);
      const token = extractToken(checkout.text);
      if (!token) throw new Error(`[${name}] Missing CSRF token on checkout.`);

      // Step 4: Register & submit checkout (cookieClient follows 302 → a=complete)
      log(`[${name}] 📝 Registering & submitting checkout...`);
      const order = await post(
        CHECKOUT_URL,
        jar,
        checkoutPayload(token, username, email.trim()),
        CHECKOUT_URL,
        OPTS,
      );
      assertNoWhmcsErrors(order.text, name);

      const ok =
        order.finalUrl.includes("a=complete") ||
        /Order Confirmation|Your order has been/i.test(order.text);
      log(
        ok
          ? `[${name}] ✅ Order placed (${order.finalUrl}).`
          : `[${name}] ⚠️ Checkout did not reach complete page — proceeding anyway.`,
        ok ? "info" : "warn",
      );

      // Step 5: Poll inbox for credentials email with M3U links
      log(`[${name}] 📬 Waiting for credentials email...`);
      const playlists = await provider.waitForEmailAndExtractPlaylists(
        credentialStore,
        { filterText, seenIds: new Set(inboxSeenIds), timeout: 120_000 },
      );
      log(
        playlists.allM3uLinks.length
          ? `[${name}] 📺 ${playlists.tvPlaylist ?? "none"}, total: ${playlists.allM3uLinks.length}`
          : `[${name}] ⚠️ No M3U links found in credentials email.`,
        playlists.allM3uLinks.length ? "info" : "warn",
      );

      // Step 6: Extract "EDIT YOUR BOUQUET NOW" (qr_edit) link from the same
      // credentials email — same format as iptvore.js, so the line shows in
      // the Execution Terminal under this service's tab.
      const bouquetEditor = await provider.waitForEmailAndExtractLink(
        credentialStore,
        { pattern: /qr_edit/, filterText, timeout: 30_000 },
      );
      if (bouquetEditor) log(`[${name}] ✏️ Bouquet editor: ${bouquetEditor}`);

      return buildResult({
        playlists,
        tvPlaylist:
          [playlists.tvPlaylist, bouquetEditor].filter(Boolean).join("\n") ||
          null,
        trialHours,
        serviceName: name,
      });
    },
  };
}
