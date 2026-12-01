/**
 * IPTVORE — free 24-hour IPTV trial.
 *
 * Site: https://iptvore.net/iptv-free-trial-service/
 *
 * Flow:
 *   1. POST /wp-json/iptvore-trial-form/v1/code    → sends 6-digit OTP email
 *   2. Poll inbox                                   → wait for 6-digit verification code
 *   3. POST /wp-json/iptvore-trial-form/v1/verify  → verify OTP, returns { ticket }
 *   4. POST /wp-json/iptvore-trial-form/v1/submit  → submit trial details, returns { redirect }
 *   5. POST /wp-json/iptvore-trial/v1/status       → poll with token from redirect hash until ready
 *
 * Retries with a fresh email when the address is rejected or already used.
 */

import { randomBytes } from "crypto";
import { buildM3u, buildResult } from "../../parsing/generators.js";
import { makeApi } from "../../http/apiClient.js";
import { retryWithFreshEmail } from "../../email/base.js";

// ── Config ────────────────────────────────────────────────────────────────────

const TAG = "IPTVOre (Real Gmail)";
const BASE = "https://iptvore.net";
const FILTER_TEXT = ["IPTVORE", "iptvore@iptvore.net"];
const TRIAL_HOURS = 24;
const TIMEOUT = 120_000;
const POLL_INTERVAL = 3_000;
const MAX_RETRIES = 5;

const RETRY_RE =
  /already (had a free trial|been)|use a gmail|disposable|not allowed|blocked/i;
const TERMINAL = new Set([
  "failed",
  "error",
  "expired",
  "not_found",
  "rejected",
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = makeApi(BASE, {
  method: "POST",
  errorDetail: (j) => j?.error ?? j?.message,
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const postForm = (path, body) =>
  api(`/wp-json/iptvore-trial-form/v1/${path}`, {
    body: { ...body, hp: "" },
    extraHeaders: { Referer: `${BASE}/iptv-free-trial-service/`, Origin: BASE },
  });

// Poll /wp-json/iptvore-trial/v1/status until status is "ready" or timeout.
async function pollForTrial(token, log) {
  const deadline = Date.now() + TIMEOUT;
  for (let attempt = 1; Date.now() < deadline; attempt++) {
    const data = await api("/wp-json/iptvore-trial/v1/status", {
      body: { token },
      extraHeaders: { Referer: `${BASE}/trial-status/`, Origin: BASE },
    });
    log(`[${TAG}] 🔄 poll #${attempt} → ${data?.status ?? "unknown"}`);

    if (data?.status === "ready" && data.trial) return data.trial;
    if (data?.error || TERMINAL.has(data?.status))
      throw new Error(
        `[${TAG}] ${data?.error ?? data?.message ?? `Trial failed (${data?.status})`}`,
      );

    await sleep(POLL_INTERVAL);
  }
  throw new Error(`[${TAG}] Timed out waiting for trial credentials.`);
}

// ── Service ───────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "iptvore",
    name: TAG,
    description: `${TRIAL_HOURS} Hours`,
    group: "world 8k",
  },

  async execute({
    provider,
    credentialStore,
    email,
    inboxSeenIds = new Set(),
    log = () => {},
  }) {
    return retryWithFreshEmail(
      async (currentEmail) => {
        const cleanEmail = currentEmail.trim();

        // Step 1: Request 6-digit OTP email.
        log(`[${TAG}] 📬 Requesting verification code for ${cleanEmail}...`);
        const sent = await postForm("code", { email: cleanEmail });
        if (!sent?.sent && !sent?.resend_in)
          throw new Error(`[${TAG}] Failed to send verification code.`);

        // Step 2: Poll inbox for verification code.
        const code = await provider.waitForVerificationCodeEmail(
          credentialStore,
          {
            filterText: FILTER_TEXT,
            seenIds: new Set(inboxSeenIds),
            timeout: TIMEOUT,
          },
        );
        if (!code)
          throw new Error(`[${TAG}] Verification code was not received.`);
        log(`[${TAG}] 🔑 Verification code received: ${code}`);

        // Step 3: Verify OTP and submit trial form.
        const { ticket } = await postForm("verify", {
          email: cleanEmail,
          code,
        });
        if (!ticket) throw new Error(`[${TAG}] Code verification failed.`);

        log(`[${TAG}] 📝 Submitting trial request...`);
        const { redirect = "" } = await postForm("submit", {
          email: cleanEmail,
          ticket,
          key: randomBytes(16).toString("hex"),
          country: "United States",
          device: "Other",
          app: "Tivimate",
          mac_app: "",
          note: "",
          traffic_source: "",
        });
        const token = redirect.split("#")[1]?.trim();
        if (!token)
          throw new Error(`[${TAG}] Missing trial status token in response.`);

        // Step 4: Poll until credentials are ready.
        const trial = await pollForTrial(token, log);
        const host = trial.servers?.[0]?.url?.replace(/\/+$/, "");
        const m3u =
          trial.m3u_url ?? buildM3u(host, trial.username, trial.password);
        const editUrl = trial.edit_url ?? null;
        log(`[${TAG}] 📺 ${m3u ?? "no M3U URL returned"}`);
        if (editUrl) log(`[${TAG}] ✏️ Bouquet editor: ${editUrl}`);

        return buildResult({
          username: trial.username ?? null,
          password: trial.password ?? null,
          tvPlaylist: [m3u, editUrl].filter(Boolean).join("\n") || null,
          allM3uLinks: m3u ? [m3u] : [],
          trialHours: TRIAL_HOURS,
          serviceName: TAG,
        });
      },
      {
        provider,
        credentialStore,
        email,
        inboxSeenIds,
        log,
        tag: TAG,
        shouldRetry: (err, attempt) =>
          attempt < MAX_RETRIES && RETRY_RE.test(err.message),
      },
    );
  },
};
