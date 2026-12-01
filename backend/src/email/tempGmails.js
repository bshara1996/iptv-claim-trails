/**
 * TempGmails disposable email provider.
 *
 * Generates real @gmail.com addresses via the TempGmails REST API.
 *
 * API:
 *   GET    /api/mail/random?t={ts}          → { account: { email }, messages: [...] }
 *   GET    /api/mail/{email}?t={ts}         → { messages: [{ id, sender, subject, body_plain }] }
 *   GET    /api/mail/message/{id}           → { sender, subject, body_plain, body_html }
 *   DELETE /api/mail/{email}?messageId={id} → { success: true }
 */

import logger from "../logger.js";
import { makeApi } from "../http/apiClient.js";
import { makeGetReader, createProviderMethods, joinFields } from "./base.js";

// ── Config ───────────────────────────────────────────────────────────────────

const BASE_URL = "https://tempgmails.com";
const TAG = "TempGmails";
const api = makeApi(BASE_URL);

// ── Inbox reader ──────────────────────────────────────────────────────────────

// Reads incoming messages, filters out initial inbox items, and deletes processed emails.
function buildReader({ address, initialIds }) {
  return {
    async fetchMessages() {
      const data = await api(
        `/api/mail/${encodeURIComponent(address)}?t=${Date.now()}`,
      );
      return (data?.messages ?? [])
        .filter((m) => !initialIds.has(m.id))
        .map((m) => ({
          id: m.id,
          preview: joinFields(m, "sender subject body_plain"),
        }));
    },

    async readMessage(id) {
      const data = await api(`/api/mail/message/${encodeURIComponent(id)}`);
      api(
        `/api/mail/${encodeURIComponent(address)}?messageId=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      ).catch(() => {});
      return joinFields(data, "subject body_plain body_html");
    },
  };
}

const getReader = makeGetReader("_tempGmailsCredential", TAG, buildReader);

// ── Provider ──────────────────────────────────────────────────────────────────

export default {
  meta: {
    id: "tempgmails",
    name: TAG,
    url: BASE_URL,
    description: "@gmail.com [Real]",
    apiOnly: true,
  },

  // Generates a Gmail address and records existing message IDs to ignore them.
  async createEmail(store) {
    logger.info(`[${TAG}] Generating real Gmail address...`);
    const data = await api(`/api/mail/random?t=${Date.now()}`);
    const address = data?.account?.email;
    if (!address)
      throw new Error(`[${TAG}] No email returned from /api/mail/random.`);

    const initialIds = new Set((data?.messages ?? []).map((m) => m.id));
    store._tempGmailsCredential = { address, initialIds };
    logger.info(`[${TAG}] Email ready: ${address}`);
    return address;
  },

  ...createProviderMethods(TAG, getReader),
};
