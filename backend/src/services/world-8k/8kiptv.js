/**
 * 8K IPTV (8kiptv.co) — 24-hour free trial via WHMCS checkout.
 *
 * Site: https://8kiptv.co/clients/
 */

import { whmcsTrialService } from "../whmcsBase.js";

export default whmcsTrialService({
  id: "8kiptv",
  name: "8K IPTV",
  group: "world 8k",
  base: "https://8kiptv.co/clients",
  productPath: "/index.php?rp=/store/free-trial/24-hour-free-trial",
  filterText: ["8kiptv", "8K IPTV", "support@8kiptv.co"],
});
