// Google Analytics 4. Off when VITE_GA_MEASUREMENT_ID is empty.
const id = import.meta.env.VITE_GA_MEASUREMENT_ID;

export function initAnalytics() {
  if (!id) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  // debug_mode in development makes events show in GA4 DebugView right away.
  window.gtag("config", id, import.meta.env.DEV ? { debug_mode: true } : {});
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

export function track(name, params) {
  if (window.gtag) window.gtag("event", name, params);
}
