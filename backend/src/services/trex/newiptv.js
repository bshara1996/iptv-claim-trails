/**
 * NewIPTV — free 24-hour IPTV trial.
 *
 * Site: https://newiptv.site/iptv-24-hour-free-trial/
 *
 * Flow:
 *   1. POST /wp-json/newiptv/v1/trial  → submit trial request
 *   2. Poll inbox                      → extract TV M3U link (VOD omitted)
 */

import { buildResult, generateUsername } from "../../parsing/generators.js";
import { jsonPost } from "../../http/cookieClient.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "NewIPTV";
const BASE = "https://newiptv.site";
const TRIAL_URL = `${BASE}/wp-json/newiptv/v1/trial`;
const REFERER = `${BASE}/iptv-24-hour-free-trial/`;
const FILTER_TEXT = ["newiptv.site", "support.newiptv@gmail.com"];
const TRIAL_HOURS = 24;

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "newiptv",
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
    // Step 1: Submit trial request.
    log(`[${TAG}] 📝 Submitting free trial request...`);
    const payload = {
      full_name: generateUsername(),
      email: email.trim(),
      countries: ["All Countries"],
      adult_channels: "no",
      device: "Android TV / Google TV",
      player_installed: "yes",
      player_name: "vlc",
    };
    const res = await jsonPost(TRIAL_URL, null, payload, {
      referer: REFERER,
      origin: BASE,
    });
    log(`[${TAG}] 📡 Response: ${JSON.stringify(res)}`);

    // Step 2: Poll inbox for credentials email (keep TV playlist only).
    log(`[${TAG}] 📬 Waiting for credentials email...`);
    const { tvPlaylist, allM3uLinks } =
      await provider.waitForEmailAndExtractPlaylists(credentialStore, {
        filterText: FILTER_TEXT,
        seenIds: new Set(inboxSeenIds),
        timeout: 120_000,
      });

    const m3u = tvPlaylist ?? allM3uLinks[0] ?? null;
    log(
      m3u
        ? `[${TAG}] 📺 ${m3u}`
        : `[${TAG}] ⚠️ No M3U links found in credentials email.`,
      m3u ? undefined : "warn",
    );

    return buildResult({
      tvPlaylist: m3u,
      allM3uLinks: m3u ? [m3u] : [],
      trialHours: TRIAL_HOURS,
      serviceName: TAG,
    });
  },
};
