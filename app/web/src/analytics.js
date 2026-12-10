// Google Analytics 4. Off when VITE_GA_MEASUREMENT_ID is empty.
const id = import.meta.env.VITE_GA_MEASUREMENT_ID;
// debug_mode makes events show in GA4 DebugView right away. Only in development.
// gtag ignores it in "config" for later events, so it also goes on each event.
const debug = import.meta.env.DEV ? { debug_mode: true } : {};

export function initAnalytics() {
  if (!id) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id, debug);
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

export function track(name, params) {
  if (window.gtag) window.gtag("event", name, { ...params, ...debug });
}
