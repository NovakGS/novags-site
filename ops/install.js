// "Install This App", on the sign-in page and in the menu. Installing from here always makes the icon open /ops/ (Gregg,
// Dec 31 2026: his icon opened novakgs.com). Chrome and Edge hand over a prompt; an iPhone needs the Share button.
let prompt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
export function installButton(button, how) {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) { button.remove(); return; }
  button.hidden = false;
  addEventListener('appinstalled', () => { button.hidden = true; how.hidden = false; how.textContent = 'Installed. Look for the Novak Ops icon.'; });
  button.addEventListener('click', () => {
    if (prompt) { prompt.prompt(); prompt = null; return; }
    how.hidden = false;
    how.textContent = /iPhone|iPad/.test(navigator.userAgent) ? 'In Safari, tap Share, then Add to Home Screen.' : 'In your browser’s menu, choose Install or Add to Home Screen. If neither is there, the app may already be installed: look for the Novak Ops icon.';
  });
}
