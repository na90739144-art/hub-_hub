// همیشه نسخه‌ی تازه از شبکه؛ حافظه‌ی پنهان فقط هنگام قطعی اینترنت.
const CACHE = "hubhub-v1";
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
