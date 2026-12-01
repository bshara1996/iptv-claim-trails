/**
 * Premium IPTV Pro (premium-iptvpro.com) — 36-hour free trial via WHMCS checkout.
 *
 * Site: https://premium-iptvpro.com/client/
 *
 * Note:
 *   The confproduct step requires `customfield[89]: "M3U"` to select the playlist type;
 *   without it WHMCS rejects the cart item with "Select Product Type is required".
 */

import { whmcsTrialService } from "../whmcsBase.js";

export default whmcsTrialService({
  id: "premiumiptvpro",
  name: "Premium IPTV Pro",
  group: "other",
  base: "https://premium-iptvpro.com/client",
  productPath: "/index.php?rp=/store/trial/24-hours-worldwide-trial",
  filterText: ["Premium IPTV Pro", "contact@premium-iptvpro.com"],
  trialHours: 36,
  confProductFields: { "customfield[89]": "M3U" },
});
