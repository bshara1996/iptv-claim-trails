/**
 * FalconIPTV — free 24-hour IPTV trial via WooCommerce registration + trial form.
 *
 * Site: https://falconiptv.top/free-trial/
 *
 * Flow:
 *   1. GET  /my-account/?redirect_to=…free-trial/ → session cookies + woocommerce-register-nonce
 *   2. POST /my-account/?redirect_to=…free-trial/ → register WooCommerce account, redirect to /free-trial/
 *   3. Parse ft_tok, ft_name & math captcha (ft_cap) on /free-trial/
 *   4. Wait briefly for ft_tok anti-bot timestamp check, then POST /free-trial/
 *   5. Extract M3U playlist URL & Xtream credentials directly from the response HTML
 */

import {
  generatePassword,
  generatePhone,
  buildResult,
} from "../../parsing/generators.js";
import { createJar, get, post } from "../../http/cookieClient.js";
import {
  extractInputValue,
  extractPlaylists,
  extractCredentials,
  extractCredsFromM3u,
  plainText,
} from "../../parsing/extractors.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "FalconIPTV";
const BASE_URL = "https://falconiptv.top";
const TRIAL_URL = `${BASE_URL}/free-trial/`;
const REG_PATH = `/my-account/?redirect_to=${encodeURIComponent(TRIAL_URL)}`;
const REG_URL = `${BASE_URL}${REG_PATH}`;
const TRIAL_HOURS = 24;
const ANTIBOT_DELAY_MS = 3_000;

// ── Helpers ───────────────────────────────────────────────────────────────────

// Parses and solves the inline arithmetic question preceding the ft_cap input.
function solveMathCaptcha(html) {
  const m = html.match(
    /(\d+)\s*([+\-*×])\s*(\d+)[^<]*<input[^>]*name=["']ft_cap["']/i,
  );
  if (!m) return null;

  const [, left, op, right] = m;
  const a = Number(left);
  const b = Number(right);
  const answer = op === "+" ? a + b : op === "-" ? a - b : a * b;
  return String(answer);
}

// Extracts inline form error messages (WooCommerce ul.woocommerce-error or falcon-trial red <p>).
function extractFormError(html) {
  const wcErr = html.match(
    /<ul[^>]*class=["'][^"']*woocommerce-error[^"']*["'][^>]*>([\s\S]*?)<\/ul>/i,
  )?.[1];
  if (wcErr) return plainText(wcErr);

  const trialErr = html.match(
    /<form[^>]*class=["'][^"']*falcon-trial[^"']*["'][^>]*>[\s\S]*?<p[^>]*color:\s*#b00020[^>]*>([\s\S]*?)<\/p>/i,
  )?.[1];
  return trialErr ? plainText(trialErr) : null;
}

// Fallback credential extraction from the Arabic trial details table.
function extractTableCreds(html) {
  const user = html
    .match(/اسم المستخدم<\/strong><\/td>\s*<td[^>]*>([^<]+)<\/td>/i)?.[1]
    ?.trim();
  const pass = html
    .match(/كلمة المرور<\/strong><\/td>\s*<td[^>]*>([^<]+)<\/td>/i)?.[1]
    ?.trim();
  return user && pass ? { user, pass } : null;
}

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "falconiptv",
    name: TAG,
    description: `${TRIAL_HOURS} Hours`,
    group: "other",
  },

  async execute({ email, log = () => {} }) {
    const jar = createJar();
    const cleanEmail = email.trim();
    const accountPassword = `${generatePassword()}#@`;

    // Step 1: Load WooCommerce registration page and harvest nonce.
    log(`[${TAG}] 🔐 Loading registration page...`);
    const { text: regPageHtml, status: regPageStatus } = await get(
      REG_URL,
      jar,
    );
    if (regPageStatus >= 400) {
      throw new Error(
        `[${TAG}] Failed to load registration page — HTTP ${regPageStatus}`,
      );
    }

    const regNonce = extractInputValue(
      regPageHtml,
      "woocommerce-register-nonce",
    );
    if (!regNonce) {
      throw new Error(`[${TAG}] Failed to extract woocommerce-register-nonce.`);
    }

    // Step 2: Register WooCommerce account (redirects to /free-trial/).
    log(`[${TAG}] 📝 Registering account for ${cleanEmail}...`);
    const {
      text: regResHtml,
      finalUrl: regFinalUrl,
      status: regStatus,
    } = await post(
      REG_URL,
      jar,
      {
        email: cleanEmail,
        password: accountPassword,
        "woocommerce-register-nonce": regNonce,
        _wp_http_referer: REG_PATH,
        register: "تسجيل جديد",
        redirect_to: TRIAL_URL,
        redirect: TRIAL_URL,
      },
      REG_URL,
    );

    if (regStatus >= 400) {
      throw new Error(`[${TAG}] Registration failed — HTTP ${regStatus}`);
    }

    const regErr = extractFormError(regResHtml);
    if (regErr && !regResHtml.includes("ft_tok")) {
      throw new Error(`[${TAG}] Registration error: ${regErr}`);
    }

    // Step 3: Ensure we have the /free-trial/ form HTML with ft_tok and math captcha.
    const trialPageHtml =
      regFinalUrl?.includes("/free-trial") && regResHtml.includes("ft_tok")
        ? regResHtml
        : (await get(TRIAL_URL, jar, { referer: REG_URL })).text;

    const ftTok = extractInputValue(trialPageHtml, "ft_tok");
    if (!ftTok) {
      throw new Error(`[${TAG}] Could not extract trial token (ft_tok).`);
    }

    const ftCap = solveMathCaptcha(trialPageHtml);
    if (!ftCap) {
      throw new Error(`[${TAG}] Could not parse verification math question.`);
    }

    const ftName =
      extractInputValue(trialPageHtml, "ft_name") || cleanEmail.split("@")[0];

    // Wait briefly so the server's ft_tok anti-bot minimum-delay check passes.
    log(
      `[${TAG}] ⏳ Solving verification (${ftCap}) and submitting trial form...`,
    );
    await new Promise((r) => setTimeout(r, ANTIBOT_DELAY_MS));

    // Step 4: Submit the free-trial form.
    const { text: trialResHtml, status: trialStatus } = await post(
      TRIAL_URL,
      jar,
      {
        ft_name: ftName,
        ft_phone: generatePhone(),
        ft_cap: ftCap,
        ft_tok: ftTok,
        ft_website: "",
        ft_submit: "1",
      },
      TRIAL_URL,
    );

    if (trialStatus >= 400) {
      throw new Error(`[${TAG}] Trial submission failed — HTTP ${trialStatus}`);
    }

    // Step 5: Extract M3U links & Xtream credentials from the response HTML.
    const playlists = extractPlaylists(trialResHtml);
    if (!playlists?.allM3uLinks?.length) {
      const formErr = extractFormError(trialResHtml);
      throw new Error(
        formErr
          ? `[${TAG}] ${formErr}`
          : `[${TAG}] M3U link not found in trial response.`,
      );
    }

    const creds =
      extractCredsFromM3u(playlists.tvPlaylist) ??
      extractCredentials(trialResHtml) ??
      extractTableCreds(trialResHtml);

    log(`[${TAG}] 📺 M3U link: ${playlists.tvPlaylist}`);

    return buildResult({
      username: creds?.user ?? null,
      password: creds?.pass ?? null,
      playlists,
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
