/**
 * IPTV Experten — free 24-hour IPTV trial.
 *
 * Site: https://iptvexperten.com
 *
 * Flow:
 *   1. GET  /sanctum/csrf-cookie  → acquire XSRF-TOKEN cookie via Laravel Sanctum
 *   2. POST /trial                → submit trial request with X-XSRF-TOKEN header
 *   3. Extract credentials & playlist_url directly from API response
 */

import { generateUsername, buildResult } from "../../parsing/generators.js";
import { createJar, get, jsonPost } from "../../http/cookieClient.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "IPTV Experten";
const BASE_URL = "https://iptvexperten.com";
const CSRF_URL = `${BASE_URL}/sanctum/csrf-cookie`;
const TRIAL_URL = `${BASE_URL}/trial`;
const TRIAL_HOURS = 24;

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "iptvexperten",
    name: TAG,
    description: `${TRIAL_HOURS} Hours[1]`,
    group: "trex",
  },

  async execute({ email, log = () => {} }) {
    const jar = createJar();

    // Step 1: Acquire CSRF token via Laravel Sanctum.
    log(`[${TAG}] 🔐 Submitting free trial request for ${email}...`);
    await get(CSRF_URL, jar);

    const xsrfToken = decodeURIComponent(jar["XSRF-TOKEN"] ?? "");
    if (!xsrfToken)
      throw new Error(
        `[${TAG}] XSRF-TOKEN cookie not set by /sanctum/csrf-cookie.`,
      );
    log(`[${TAG}] 🔑 CSRF token acquired via Sanctum.`);

    // Step 2: Submit trial request.
    log(`[${TAG}] 📝 Submitting trial form...`);
    const res = await jsonPost(
      TRIAL_URL,
      jar,
      {
        name: generateUsername(),
        email: email.trim(),
        device_type: "m3u",
        bouquet_id: "6",
      },
      {
        referer: TRIAL_URL,
        origin: BASE_URL,
        extraHeaders: { "X-XSRF-TOKEN": xsrfToken },
      },
    );
    log(`[${TAG}] 📡 Trial API response: ${JSON.stringify(res)}`);

    if (res?.success === false)
      throw new Error(res.message ?? `[${TAG}] Trial submission failed.`);

    // Step 3: Extract credentials and playlist URLs directly from the response.
    const creds = res?.credentials ?? {};
    const tvPlaylist = creds.playlist_url ?? null;
    const secondaryPlaylist = creds.playlist_url_2 ?? null;
    const allM3uLinks = [tvPlaylist, secondaryPlaylist].filter(Boolean);

    if (!allM3uLinks.length)
      log(`[${TAG}] ⚠️ No M3U URL found in response.`, "warn");
    else
      log(
        `[${TAG}] 📺 ${tvPlaylist ?? allM3uLinks[0]}, total: ${allM3uLinks.length}`,
      );

    return buildResult({
      username: creds.username ?? null,
      password: creds.password ?? null,
      tvPlaylist,
      allM3uLinks,
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
