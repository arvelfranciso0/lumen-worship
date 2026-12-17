const { shell } = require("electron");

// Keeps a window on Lumen's own pages: other addresses open in the browser instead and new windows are refused.
function guardNavigation(webContents) {
  const sameOrigin = (url) => {
    const currentUrl = webContents.getURL();
    if (!currentUrl) return true;
    try {
      return new URL(url).origin === new URL(currentUrl).origin;
    } catch {
      return false;
    }
  };
  const openOutside = (url) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  };
  webContents.on("will-navigate", (navigationEvent, url) => {
    if (sameOrigin(url)) return;
    navigationEvent.preventDefault();
    openOutside(url);
  });
  webContents.on("will-redirect", (navigationEvent, url) => {
    if (!sameOrigin(url)) navigationEvent.preventDefault();
  });
  webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
}

module.exports = { guardNavigation };
