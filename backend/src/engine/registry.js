/**
 * engine/registry.js
 *
 * Central registry of all email providers and registration services.
 *
 * Exports:
 *   emailProviders        — ordered list of all email provider objects
 *   registrationServices  — ordered list of all registration service objects
 *   getProvider(id)       — looks up a provider by meta.id, returns null if not found
 *   getService(id)        — looks up a service by meta.id, returns null if not found
 *
 * To add a provider: create email/<name>.js, import it, append to emailProviders.
 * To add a service:  create services/<name>.js, import it, append to registrationServices.
 */

// ── Email providers ───────────────────────────────────────────────────────────

import EmailnatorProvider from "../email/emailnator.js";
import TempTfProvider from "../email/tempTf.js";
import DropMailProvider from "../email/dropmail.js";
import FiveMinMailProvider from "../email/fiveMinMail.js";
import TempMailIngProvider from "../email/tempmailIng.js";
import BestMailProvider from "../email/bestTempMail.js";
import TempMailFishProvider from "../email/tempMailFish.js";
import TempMailHubTechProvider from "../email/tempMailHubTech.js";
import TempGmailerProvider from "../email/tempgmailer.js";
import TempGmailsProvider from "../email/tempGmails.js";
import TrueTempMailProvider from "../email/truetempmail.js";
import InstantTempEmailProvider from "../email/instantTempEmail.js";

// ── Russian services ──────────────────────────────────────────────────────────

import Y666Service from "../services/russian-services/y666.js";
import IptvDirektService from "../services/russian-services/iptvdirekt.js";
import VeleStoreService from "../services/russian-services/velestore.js";
import TvBoomService from "../services/russian-services/tvboom.js";
import StreamingElbusService from "../services/russian-services/streamingelbus.js";
import UspehService from "../services/russian-services/jwt-verify/uspeh.js";
import RuTvService from "../services/russian-services/jwt-verify/rutv.js";

// ── VIP Winter services ────────────────────────────────────────────────────────

import IiptvCanadaService from "../services/vip-winter/iiptvcanada.js";
import V12IptvService from "../services/vip-winter/v12iptv.js";
import WebestIptvService from "../services/vip-winter/webestiptv.js";

// ── Golden services ──────────────────────────────────────────────────────────

import SoxProviderService from "../services/golden/soxprovider.js";
import IptvDigiService from "../services/golden/iptvdigi.js";
import Watch5TvService from "../services/golden/watch5tv.js";
import StrevioService from "../services/golden/strevio.js";

// ── Trex services ──────────────────────────────────────────────────────────────

import IptvTrexService from "../services/trex/iptvtrex.js";
import TvonnetService from "../services/trex/tvonnet.js";
import TivigoService from "../services/trex/tivigo.js";
import MikaTvService from "../services/trex/mikatv.js";
import NewIptvService from "../services/trex/newiptv.js";
import IptvExpertenService from "../services/trex/iptvexperten.js";
import TrexIptvService from "../services/trex/trexiptv.js";
import BalkanSbsService from "../services/trex/balkansbs.js";

// ── World 8K services ─────────────────────────────────────────────────────────

import TvCornService from "../services/world-8k/tvcorn.js";
import IptvOreService from "../services/world-8k/iptvore.js";
import VoltixTvService from "../services/world-8k/voltixtv.js";
import EightKIptvService from "../services/world-8k/8kiptv.js";

// ── Other services ────────────────────────────────────────────────────────────

import GreatestIptvService from "../services/other/greatestiptv.js";
import PremiumIptvProService from "../services/other/premiumiptvpro.js";
import SalesCornerService from "../services/other/salescorner.js";
import OrigineTvService from "../services/other/originetv.js";
import FalconIptvService from "../services/other/falconiptv.js";

// ── Exports ───────────────────────────────────────────────────────────────────

export const emailProviders = [
  EmailnatorProvider,
  TempTfProvider,
  TempGmailsProvider,
  TempGmailerProvider,
  TrueTempMailProvider,
  TempMailHubTechProvider,

  DropMailProvider,
  FiveMinMailProvider,
  TempMailIngProvider,
  BestMailProvider,
  TempMailFishProvider,
  InstantTempEmailProvider,
];

export const registrationServices = [
  // Russian
  Y666Service,
  IptvDirektService,
  VeleStoreService,
  TvBoomService,
  StreamingElbusService,
  UspehService,
  RuTvService,

  // VIP Winter
  IiptvCanadaService,
  V12IptvService,
  WebestIptvService,

  // Golden
  SoxProviderService,
  IptvDigiService,
  Watch5TvService,
  StrevioService,

  // Trex
  IptvTrexService,
  TvonnetService,
  TivigoService,
  MikaTvService,
  NewIptvService,
  IptvExpertenService,
  TrexIptvService,
  BalkanSbsService,

  // World 8K
  TvCornService,
  IptvOreService,
  VoltixTvService,
  EightKIptvService,

  // Other
  GreatestIptvService,
  PremiumIptvProService,
  SalesCornerService,
  OrigineTvService,
  FalconIptvService,
];

// Looks up a provider by its meta.id. Returns null if not found.
export function getProvider(id) {
  return emailProviders.find((p) => p.meta.id === id) ?? null;
}

// Looks up a service by its meta.id. Returns null if not found.
export function getService(id) {
  return registrationServices.find((s) => s.meta.id === id) ?? null;
}
