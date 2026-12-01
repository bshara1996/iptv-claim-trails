/**
 * InstantTempEmail disposable email provider.
 *
 * Creates a temporary mailbox and reads its inbox through the InstantTempEmail API.
 *
 * API:
 *   POST /api/create        → { address, expires, token }
 *   GET  /api/inbox/{token} → { address, emails: [{ id, from, subject, body_text, body_html }], expires }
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

const BASE_URL = "https://instanttempemail.com";
const TAG = "InstantTempEmail";
const api = makeApi(BASE_URL);

const MESSAGE_FIELDS = "subject from body_text body_html";

// ── Inbox reader ─────────────────────────────────────────────────────────────

// Polls the inbox and caches messages so readMessage can look them up by id.
function buildReader({ token }) {
  let messages = [];
  const find = (id) =>
    messages.find((m, i) => String(messageIdOf(m, i)) === String(id));

  return {
    async fetchMessages() {
      const res = await api(`/api/inbox/${encodeURIComponent(token)}`);
      messages = Array.isArray(res?.emails) ? res.emails : [];
      return messages.map((m, i) => ({
        id: messageIdOf(m, i),
        preview: joinFields(m, MESSAGE_FIELDS),
      }));
    },

    readMessage: (id) => joinFields(find(id), MESSAGE_FIELDS),
  };
}

const getReader = makeGetReader(
  "_instantTempEmailCredential",
  TAG,
  buildReader,
);

// ── Provider ─────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "instanttempemail",
    name: TAG,
    url: BASE_URL,
    description: "@fpklm.com",
    apiOnly: true,
  },

  // Creates a temporary mailbox and stores its token for inbox polling.
  async createEmail(store) {
    logger.info(`[${TAG}] Creating mailbox...`);
    const { address, token } = await api("/api/create", { method: "POST" });
    if (!address || !token)
      throw new Error(`[${TAG}] No mailbox returned from /api/create.`);

    store._instantTempEmailCredential = { address, token };
    logger.info(`[${TAG}] Email ready: ${address}`);
    return address;
  },

  ...createProviderMethods(TAG, getReader),
};
