/**
 * MikaTV — free 24-hour IPTV trial.
 *
 * Site: https://mikatv.com
 *
 * Flow:
 *   1. POST /register.php        → create account, trigger verification email
 *   2. Poll inbox                → open verify link to activate account
 *   3. POST /login.php           → authenticate session
 *   4. POST /generate-trial.php  → provision trial (region=world)
 *   5. GET  /dashboard.php       → extract M3U links, credentials & expiry
 */

import { generateUsername, buildResult } from "../../parsing/generators.js";
import { createJar, get, post } from "../../http/cookieClient.js";
import {
  extractCsrfToken,
  extractInputValue,
  extractPlaylists,
  extractCredentials,
  extractCredsFromM3u,
  stripHtml,
} from "../../parsing/extractors.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "MikaTV";
const BASE = "https://mikatv.com";
const TRIAL_HOURS = 24;
const PASSWORD = "123456789abc";
const FILTER_TEXT = ["MikaTV", "contact@mikatv.com"];
const VERIFY_PATTERN = /verify\.php\?t=[^"'\s]+/i;

const url = (p) =>
  p.startsWith("http") ? p : `${BASE}/${p.replace(/^\//, "")}`;

// ── Helpers ───────────────────────────────────────────────────────────────────

// alert-err banner text, or null.
const alertError = (html) => {
  const m = html.match(
    /<div[^>]*class=["'][^"']*alert-err[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  return m ? stripHtml(m[1]) : null;
};

// GETs a form page, extracts its CSRF, POSTs fields; throws on alert-err.
async function submitForm(jar, path, fields, fallbackCsrf = null) {
  const { text: page } = await get(url(path), jar);
  const csrf =
    extractInputValue(page, "csrf") ?? extractCsrfToken(page) ?? fallbackCsrf;
  if (!csrf)
    throw new Error(`[${TAG}] Could not extract CSRF token from ${path}.`);

  const res = await post(url(path), jar, { csrf, ...fields });
  const err = alertError(res.text);
  if (err) throw new Error(`[${TAG}] ${err}`);
  return { ...res, csrf };
}

// Playlists, Xtream credentials, and Unix expiry from dashboard HTML.
const parseDashboard = (html) => {
  const playlists = extractPlaylists(html);
  const creds =
    extractCredsFromM3u(playlists?.tvPlaylist) ?? extractCredentials(html);
  const exp = html.match(/class=["']cd["'][^>]*data-exp=["'](\d+)["']/i)?.[1];
  return {
    playlists,
    username: creds?.user ?? null,
    password: creds?.pass ?? null,
    expiryDate: exp ? new Date(+exp * 1000) : null,
  };
};

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "mikatv",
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
    const username = generateUsername();

    // Step 1: Register account.
    log(`[${TAG}] 📝 Registering ${username} / ${email}`);
    const { csrf } = await submitForm(jar, "/register.php", {
      website: "",
      username,
      email,
      name: username,
      password: PASSWORD,
      password_confirm: PASSWORD,
    });

    // Step 2: Poll inbox for the verification link, then activate.
    log(`[${TAG}] 📬 Waiting for verification email...`);
    const verifyLink = await provider.waitForEmailAndExtractLink(
      credentialStore,
      {
        filterText: FILTER_TEXT,
        seenIds: new Set(inboxSeenIds),
        timeout: 120_000,
        pattern: VERIFY_PATTERN,
      },
    );
    if (!verifyLink)
      throw new Error(`[${TAG}] Verification email was not received in time.`);

    log(`[${TAG}] 🔗 Activating account...`);
    await get(url(verifyLink), jar);

    // Step 3: Log in.
    log(`[${TAG}] 🔑 Logging in as ${email}...`);
    const { csrf: loginCsrf } = await submitForm(
      jar,
      "/login.php?verified=1",
      { identifier: email, password: PASSWORD },
      csrf,
    );

    // Step 4: Generate trial (region=world).
    log(`[${TAG}] 🚀 Generating trial (region=world)...`);
    const { text: trialHtml, finalUrl } = await submitForm(
      jar,
      "/generate-trial.php",
      { region: "world" },
      loginCsrf,
    );

    // Step 5: Extract M3U links and credentials from the dashboard.
    const html = finalUrl.includes("dashboard.php")
      ? trialHtml
      : (await get(url("/dashboard.php"), jar)).text;
    const trial = parseDashboard(html);

    if (trial.playlists?.tvPlaylist)
      log(`[${TAG}] 📺 M3U link: ${trial.playlists.tvPlaylist}`);
    else log(`[${TAG}] ⚠️ M3U link not found on dashboard.`, "warn");

    return buildResult({
      username: trial.username ?? username,
      password: trial.password ?? PASSWORD,
      tvPlaylist: trial.playlists?.tvPlaylist ?? null,
      vodPlaylist: null, // MikaTV does not provide a VOD playlist
      allM3uLinks: trial.playlists?.tvPlaylist
        ? [trial.playlists.tvPlaylist]
        : [],
      expiryDate: trial.expiryDate,
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
