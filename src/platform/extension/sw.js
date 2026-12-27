/**
 * V5.3: background worker of the extension. Every listener is registered at the TOP LEVEL, in
 * the first turn: Chrome only delivers the event that woke the worker to those (a listener added
 * later, in a callback, may miss it, and the proxy password is then never given).
 */
import { creerVpn } from "./vpn.js";
import { CLE_VPN, REVEIL_VPN } from "../../core/vpnProxy.js";

const vpn = creerVpn();
const SITES = { urls: ["<all_urls>"] };

/** Without the optional host permissions Chrome refuses the listeners: tried again when granted. */
function brancherWebRequest() {
  const { onAuthRequired, onCompleted } = chrome.webRequest;
  try {
    // Removed first: a listener refused earlier may still be reported as present.
    onAuthRequired.removeListener(vpn.surAuth);
    onCompleted.removeListener(vpn.surRequeteReussie);
    onAuthRequired.addListener(vpn.surAuth, SITES, ["asyncBlocking"]);
    onCompleted.addListener(vpn.surRequeteReussie, SITES);
  } catch (e) {
    console.debug("[VPN] webRequest:", e?.message);
  }
}
brancherWebRequest();
chrome.permissions.onAdded.addListener(brancherWebRequest);
chrome.proxy.onProxyError.addListener((details) => {
  vpn.signalerErreurServeur(details);
});
chrome.runtime.onStartup.addListener(() => vpn.reappliquer());
chrome.runtime.onInstalled.addListener(() => vpn.reappliquer());

/**
 * Chrome does not wake a sleeping worker for a proxy password request: the page would hang.
 * So the worker is woken at the activation (message) and stays awake while the VPN is on
 * (an extension API call every 20 s resets Chrome's 30 s idle timer).
 */
let veille = null;
async function suivreVeille() {
  const { actif } = await vpn.lire();
  if (actif && !veille) veille = setInterval(() => chrome.runtime.getPlatformInfo(), 20_000);
  else if (!actif && veille) {
    clearInterval(veille);
    veille = null;
  }
}
chrome.storage.onChanged.addListener((changements, zone) => {
  if (zone === "local" && CLE_VPN in changements) suivreVeille();
});
chrome.runtime.onMessage.addListener((message, _expediteur, repondre) => {
  if (message?.type !== REVEIL_VPN) return;
  repondre({ pret: true });
});
suivreVeille();
