// Pushes today's plan summary to the native home-screen widget.
// No-op when the Widget plugin isn't present (browser / web preview).

export function updateWidget({ action = '', book = '', hasPlan = false } = {}) {
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Widget;
  if (!P) return;
  P.update({ action: String(action), book: String(book), hasPlan: !!hasPlan }).catch(() => {});
}
