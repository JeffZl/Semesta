/** The push services of Chrome, Edge on Windows, Firefox, and Safari. */
const HOSTS = ["fcm.googleapis.com", "web.push.apple.com"];
const DOMAINS = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

/**
 * Whether the server may send to this address. A browser chooses the address, so without this check anyone
 * could make the server call any computer on the internet.
 */
export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username } = new URL(endpoint);
  return (
    protocol === "https:" &&
    port === "" &&
    username === "" &&
    (HOSTS.includes(hostname) || DOMAINS.some((domain) => hostname.endsWith(domain)))
  );
}
