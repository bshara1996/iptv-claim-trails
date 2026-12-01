/**
 * IPTV Trex (iptvtrex.co) — 24-hour free trial via WHMCS checkout.
 *
 * Site: https://iptvtrex.co/members/
 *
 * The "EDIT YOUR BOUQUET NOW" qr_edit link from the credentials email is
 * extracted by the shared WHMCS flow (whmcsBase.js step 6): it is logged to
 * the Execution Terminal as `[IPTV Trex (Official)] ✏️ Bouquet editor: <url>`
 * and stacked onto tvPlaylist.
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
