/**
 * TIVIGO — free 24-hour IPTV trial via WordPress AJAX.
 *
 * Site: https://tivigoapp.com/en/best-iptv-subscription/
 *
 * Flow:
 *   1. POST /wp-admin/admin-ajax.php (action: tivigo_trial_nonce)   → fetch fresh nonce
 *   2. POST /wp-admin/admin-ajax.php (action: tivigo_request_trial) → submit trial request
 *   3. Poll inbox                                                   → extract M3U links from email
 */
import { buildResult } from "../../parsing/generators.js";
import { createJar, post } from "../../http/cookieClient.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "TIVIGO";
const BASE_URL = "https://tivigoapp.com";
const PAGE_URL = `${BASE_URL}/en/best-iptv-subscription/`;
const AJAX_URL = `${BASE_URL}/wp-admin/admin-ajax.php`;
const FILTER_TEXT = ["tivigo", "tivigoapp"];
const TRIAL_HOURS = 24;

// ── Helpers ───────────────────────────────────────────────────────────────────

// Posts a WordPress AJAX action, parses JSON, and throws on non-JSON or failure.
async function ajaxPost(jar, body, fallbackMsg) {
  const { text } = await post(AJAX_URL, jar, body, PAGE_URL, {
    origin: BASE_URL,
  });
  let res;
  try {
    res = JSON.parse(text);
  } catch {
    throw new Error(`[${TAG}] Unexpected response: ${text.slice(0, 120)}`);
  }
  if (!res?.success) {
    const msg =
      res?.data?.message ?? (typeof res?.data === "string" ? res.data : null);
    throw new Error(`[${TAG}] ${msg || fallbackMsg}`);
  }
  return res;
}

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "tivigo",
    name: TAG,
    description: `${TRIAL_HOURS} Hours`,
    group: "trex",
  },

  async execute({
    provider,
    credentialStore,
    email,
    inboxSeenIds = new Set(),
    log = () => {},
  }) {
    const jar = createJar();

    // Step 1: Fetch a fresh trial nonce
    log(`[${TAG}] 🔐 Fetching trial nonce...`);
    const nonceRes = await ajaxPost(
      jar,
      { action: "tivigo_trial_nonce" },
      "Unable to verify trial request.",
    );
    const nonce = nonceRes.data?.nonce;
    if (!nonce) throw new Error(`[${TAG}] Nonce missing from response.`);

    // Step 2: Submit the trial request
    log(`[${TAG}] 📝 Submitting trial request for ${email}...`);
    const trialRes = await ajaxPost(
      jar,
      {
        email: email.trim(),
        country: "CH",
        "countries[]": "ALL",
        device: "smart_tv",
        phone: "",
        privacy_consent: "yes",
        marketing: "1",
        action: "tivigo_request_trial",
        language: "en",
        source: PAGE_URL,
        nonce,
      },
      "Trial request rejected.",
    );
    log(`[${TAG}] 📡 Response: ${JSON.stringify(trialRes)}`);

    // Step 3: Poll inbox for credentials email
    log(`[${TAG}] 📬 Waiting for credentials email...`);
    const playlists = await provider.waitForEmailAndExtractPlaylists(
      credentialStore,
      {
        filterText: FILTER_TEXT,
        seenIds: new Set(inboxSeenIds),
        timeout: 120_000,
      },
    );

    if (playlists.allM3uLinks.length)
      log(`[${TAG}] 📺 ${playlists.tvPlaylist ?? playlists.allM3uLinks[0]}`);
    else log(`[${TAG}] ⚠️ No M3U links found in credentials email.`, "warn");

    return buildResult({
      playlists,
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
