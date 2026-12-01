/**
 * Temp.tf disposable email provider.
 *
 * Generates temporary addresses and reads inbox through the public REST API.
 * No account, API key, or token required.
 *
 * API:
 *   GET  /account?providers={p}&dot={d}&plus={s} → { email }
 *   POST /check  { email }                       → { data: [{ id, from, subject, body }] }
 */

import logger from "../logger.js";
import { makeApi } from "../http/apiClient.js";
import {
  makeGetReader,
  createProviderMethods,
  messageIdOf,
  joinFields,
} from "./base.js";

// ── Config ───────────────────────────────────────────────────────────────────

const BASE_URL = "https://temp.tf/api";
const TAG = "Temp.tf";
const api = makeApi(BASE_URL);

// Options: GMAIL ("gmail" | "outlook" | "hotmail"), DOT_OR_PLUS ("dot" | "plus")
const GMAIL = "gmail";
const DOT_OR_PLUS = "dot";

const PREVIEW_FIELDS = "from subject body";
const CONTENT_FIELDS = "subject from body";

// ── Inbox reader ──────────────────────────────────────────────────────────────

// Temp.tf includes full message body in /check response; messages are cached locally.
function buildReader(address) {
  let cache = [];

  return {
    async fetchMessages() {
      const res = await api("/check", {
        method: "POST",
        body: { email: address },
      });
      cache = res?.data ?? [];
      return cache.map((msg, i) => ({
        id: messageIdOf(msg, i),
        preview: joinFields(msg, PREVIEW_FIELDS),
      }));
    },

    async readMessage(id) {
      const msg = cache.find(
        (m, i) => String(messageIdOf(m, i)) === String(id),
      );
      return msg ? joinFields(msg, CONTENT_FIELDS) : "";
    },
  };
}

const getReader = makeGetReader("_tempTfAddress", TAG, buildReader);

// ── Provider ──────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "temptf",
    name: TAG,
    url: "https://temp.tf",
    description: `${DOT_OR_PLUS} ${GMAIL}`,
    apiOnly: true,
  },

  async createEmail(store) {
    logger.info(`[${TAG}] Generating ${GMAIL} address...`);
    const q = new URLSearchParams({
      dot: DOT_OR_PLUS === "dot" ? "1" : "0",
      plus: DOT_OR_PLUS === "plus" ? "1" : "0",
      providers: GMAIL,
    });

    const data = await api(`/account?${q}`);
    const address = data?.email;
    if (!address) throw new Error(`[${TAG}] No email returned from /account.`);

    store._tempTfAddress = address;
    logger.info(`[${TAG}] Email ready: ${address}`);
    return address;
  },

  ...createProviderMethods(TAG, getReader),
};
