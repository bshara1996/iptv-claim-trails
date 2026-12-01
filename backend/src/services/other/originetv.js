/**
 * OrigineTV — free trial via JSON API.
 *
 * Site: https://trial.originetv.com/
 *
 * Flow:
 *   1. POST /api/trial  → submit trial request with generated trialId + user details.
 *   2. Poll inbox       → extract M3U link from credentials email.
 *
 * trialId format: TR-YYYYMMDDHHmmss-XXXXX  (timestamp + 5 random uppercase alphanum chars)
 */
import { simplePost } from "../../engine/simplePost.js";
import { generateUsername } from "../../parsing/generators.js";

const BASE_URL = "https://trial.originetv.com";

// Generates a trialId in the format TR-YYYYMMDDHHmmss-XXXXX
function generateTrialId() {
  const now = new Date();
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  const ts =
    now.getFullYear() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds());
  const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const suffix = Array.from(
    { length: 5 },
    () => CHARS[Math.floor(Math.random() * CHARS.length)],
  ).join("");
  return `TR-${ts}-${suffix}`;
}

export default simplePost({
  meta: {
    id: "originetv",
    name: "OrigineTV",
    description: "24 Hours",
    group: "other",
  },
  url: `${BASE_URL}/api/trial`,
  referer: `${BASE_URL}/`,
  origin: BASE_URL,
  filterText: ["OrigineTV", "contact@originetv.com"],
  payload: (email) => ({
    trialId: generateTrialId(),
    fullName: generateUsername(),
    whatsapp: "+972123456789",
    email: email.trim(),
    iptvApp: "",
    device: "Windows",
    mac_address: "",
  }),
});
