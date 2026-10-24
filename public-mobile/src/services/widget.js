// Pushes today's plan to the native swipeable home-screen widget.
// No-op when the Widget plugin isn't present (browser / web preview).

function plugin() {
  return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Widget) || null;
}

export function updateWidget({ hasPlan = false, items = [] } = {}) {
  const P = plugin();
  if (!P) return;
  P.update({
    hasPlan: !!hasPlan,
    items: Array.isArray(items) ? items : [],
  }).catch(() => {});
}

// Return any item ids the user marked done in the widget while the app was
// closed. Native side clears the queue once we read it.
export async function drainWidgetDoneQueue() {
  const P = plugin();
  if (!P || !P.drainDoneQueue) return [];
  try {
    const { ids } = await P.drainDoneQueue();
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}
