// 오프라인 캐시: 화면 파일만 저장해요 (지출 데이터는 캐시하지 않아요)
const CACHE = "pinch-pennies-v267";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "town.js","plus.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== "pp-share").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 네트워크 우선 → 실패하면 캐시 (업데이트가 바로 반영되도록)
self.addEventListener("fetch", (e) => {
  // 📤 안드로이드 공유하기: 메모 앱에서 공유한 텍스트를 서버로 보내지 않고 기기 안에서 바로 앱에 넘겨요
  if (e.request.method === "POST" && new URL(e.request.url).pathname.endsWith("/share-target")) {
    e.respondWith((async () => {
      let t = "";
      try {
        const fd = await e.request.formData();
        const f = fd.get("file");
        if (f && typeof f.text === "function") t = await f.text();
        if (!t) t = fd.get("text") || "";
        const ti = fd.get("title") || "";
        if (ti && t.indexOf(ti) < 0 && /\d{4}[.\-/]|:/.test(ti)) t = ti + "\n" + t;   // 제목 줄에 날짜·예산이 있으면 함께 읽어요
      } catch (err) {}
      const c = await caches.open("pp-share");
      await c.put("./__shared", new Response(t, { headers: { "content-type": "text/plain; charset=utf-8" } }));
      return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
    })());
    return;
  }
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    // no-cache: 매번 서버에 새 버전이 있는지 확인해요 (GitHub Pages는 10분 동안 브라우저 캐시를 쓰게 해서, 그대로 두면 배포 직후 옛 화면이 보여요)
    fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" })
      .then((res) => {
        if (!res.ok) return res;
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
