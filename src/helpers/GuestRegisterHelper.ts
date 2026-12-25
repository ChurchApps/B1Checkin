import { roots, selfHosted } from "./SelfHost";
import { ServerHelper } from "./ServerHelper";

const guestPage = (subDomain: string) => (selfHosted ? roots().app : `https://${subDomain}.b1.church`) + "/guest-register";

export class GuestRegisterHelper {
  // The form lives on the B1App site, and a server address entered on the station does not say where that is.
  static get isAvailable() { return !ServerHelper.address; }

  // Shared by the QR code and the on-kiosk WebView so the two can't drift apart.
  static getUrl = (subDomain: string, serviceId: string) => guestPage(subDomain) + "?serviceId=" + encodeURIComponent(serviceId);

  // Keeps the kiosk WebView on the guest form; the B1App site header would otherwise let a guest browse away.
  static isAllowedNavigation = (url: string, subDomain: string) => {
    if (url === "about:blank") return true;
    const base = guestPage(subDomain);
    return url === base || url.startsWith(base + "?");
  };
}
