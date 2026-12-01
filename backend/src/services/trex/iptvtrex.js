/**
 * IPTV Trex (iptvtrex.co) — 24-hour free trial via WHMCS checkout.
 *
 * Site: https://iptvtrex.co/members/
 */

import { whmcsTrialService } from "../whmcsBase.js";

export default whmcsTrialService({
  id: "iptvtrex",
  name: "IPTV Trex (Official)",
  group: "trex",
  base: "https://iptvtrex.co/members",
  productPath: "/index.php?rp=/store/free-trial-iptv/trex",
  filterText: ["iptvtrex", "IPTV Trex", "support@iptvtrex.co"],
});
