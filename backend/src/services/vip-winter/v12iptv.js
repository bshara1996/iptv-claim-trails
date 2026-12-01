/**
 * V12 IPTV (v12iptv.co) — 24-hour free trial via WHMCS checkout.
 *
 * Site: https://v12iptv.co/clients/
 */

import { whmcsTrialService } from "../whmcsBase.js";

export default whmcsTrialService({
  id: "v12iptv",
  name: "V12 IPTV [5 Min]",
  group: "vip winter",
  base: "https://v12iptv.co/clients",
  productPath: "/index.php?rp=/store/free-trial-iptv/free-trial-iptv",
  filterText: ["v12iptv", "V12 IPTV", "support@v12iptv.co"],
});
