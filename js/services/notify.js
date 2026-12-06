export function vibrate(settings) { if (settings.vib && navigator.vibrate) navigator.vibrate([200, 100, 200]); }
export function showNotification(settings, text) {
  try { if (settings.notif && Notification.permission === "granted") new Notification("Lock in", { body: text, icon: "icons/icon-192.png", tag: "lockin" }); } catch { /* unsupported */ }
}
export const notificationsSupported = () => typeof Notification !== "undefined";
export async function requestNotifications() {
  try { return (await Notification.requestPermission()) === "granted"; } catch { return false; }
}
