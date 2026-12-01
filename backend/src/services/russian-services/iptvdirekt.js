/**
 * IPTVdirekt — free 24-hour IPTV trial (hCaptcha-protected form).
 *
 * Site: https://iptvdirekt.co/trial/
 *
 * Flow:
 *   1. awaitCaptcha  → prompt user to solve hCaptcha in UI.
 *   2. POST /trial/  → submit email + dual hCaptcha fields.
 *   3. Poll inbox    → extract M3U playlist links.
 *
 * Notes:
 *   - Sends both `g-recaptcha-response` and `h-captcha-response` with the same
 *     token (WordPress hCaptcha plugin dual-field compatibility).
 */
import { buildResult } from "../../parsing/generators.js";
import { post } from "../../http/cookieClient.js";
import { errSnippet, plainText } from "../../parsing/extractors.js";
import { awaitCaptcha } from "../../engine/captcha.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "IPTVdirekt";
const TRIAL_URL = "https://iptvdirekt.co/trial/";
const SITEKEY = "f3f227a4-5c8a-4cc4-aa1c-136661029cc6";
const TRIAL_HOURS = 24;
const FILTER_TEXT = ["IPTVdirekt", "support@iptvdirektmail.co"];

const SUCCESS_RE =
  /iptv-alert-success|created|account has been|sent your login|login details|credentials|skapat|skickat|🎉/i;

// ── Helpers ───────────────────────────────────────────────────────────────────

// Translates alert text to English via Google Translate; falls back to original.
const toEnglish = (text) =>
  fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(text)}`,
    { signal: AbortSignal.timeout(6_000) },
  )
    .then((r) => (r.ok ? r.json() : null))
    .then(
      (j) =>
        j?.[0]
          ?.map((s) => s?.[0])
          .filter(Boolean)
          .join("") || text,
    )
    .catch(() => text);

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "iptvdirekt",
    name: TAG,
    description: `${TRIAL_HOURS} Hours[1]`,
    group: "russian",
  },

  async execute({
    provider,
    credentialStore,
    email,
    taskId,
    emitter,
    inboxSeenIds = new Set(),
    log = () => {},
  }) {
    // Step 1: Prompt user to solve hCaptcha.
    const captchaToken = await awaitCaptcha(
      taskId,
      emitter,
      TRIAL_URL,
      SITEKEY,
      TAG,
      log,
      "hcaptcha",
    );
    log(`[${TAG}] ✅ hCaptcha solved — submitting trial form for ${email}...`);

    // Step 2: Submit trial form (dual captcha fields for WordPress hCaptcha plugin).
    const { status, text } = await post(
      TRIAL_URL,
      null,
      {
        email: email.trim(),
        "g-recaptcha-response": captchaToken,
        "h-captcha-response": captchaToken,
      },
      TRIAL_URL,
    );

    const alertMatch = text?.match(
      /<div[^>]*class="([^"]*iptv-alert[^"]*)"[^>]*>([\s\S]*?)<\/div>/i,
    );
    const alertClass = alertMatch?.[1] ?? "";
    const alertText = alertMatch?.[2] ? plainText(alertMatch[2]) : null;

    if (status >= 400) {
      const reason = alertText ?? errSnippet(text ?? "");
      throw new Error(
        `[${TAG}] Trial form rejected (HTTP ${status}): ${reason}`,
      );
    }

    // Surface inline warning/error alerts (e.g. daily limit) unless it's a success banner.
    if (alertText && !SUCCESS_RE.test(`${alertClass} ${alertText}`)) {
      const en = await toEnglish(alertText);
      const note = en !== alertText ? `${en} (${alertText})` : alertText;
      log(`[${TAG}] ⚠️ ${note}`, "warn");
      return buildResult({
        status: "warning",
        note,
        trialHours: TRIAL_HOURS,
        serviceName: TAG,
      });
    }

    // Step 3: Poll inbox for credentials email and extract M3U links.
    log(`[${TAG}] 📬 Waiting for credentials email...`);
    const playlists = await provider.waitForEmailAndExtractPlaylists(
      credentialStore,
      {
        filterText: FILTER_TEXT,
        seenIds: new Set(inboxSeenIds),
        timeout: 120_000,
      },
    );

    log(
      playlists.allM3uLinks.length
        ? `[${TAG}] 📺 TV: ${playlists.tvPlaylist ?? "none"} (${playlists.allM3uLinks.length} links)`
        : `[${TAG}] ⚠️ No M3U links found.`,
      playlists.allM3uLinks.length ? undefined : "warn",
    );

    return buildResult({
      playlists,
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
