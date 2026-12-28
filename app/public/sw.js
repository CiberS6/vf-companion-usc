/* Guarda o site no aparelho, para abrir sem rede. O maps.db não passa por aqui. */
const CACHE = "vf-usc-2";
const HOME = new URL("./", self.location).href;
const CHARTS = new URL("charts.json", self.location).href;
const KNOWN = new URL("usc-charts.json", self.location).href;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch(HOME, { cache: "reload" });
    const html = await page.clone().text();
    // Os nomes dos ficheiros mudam em cada versão: lê-os da própria página.
    const files = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|webmanifest))"/g)].map((m) => new URL(m[1], HOME).href);
    await cache.put(HOME, page);
    await cache.addAll([CHARTS, KNOWN, ...files]);
    for (const file of files.filter((f) => f.endsWith(".css"))) {
      const css = await (await cache.match(file)).text();
      await cache.addAll([...css.matchAll(/url\(["']?([^"')]+\.woff2)/g)].map((m) => new URL(m[1], file).href));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("vf-usc-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

const save = async (key, response) => {
  if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // As imagens das charts são grandes e já ficam na cache do browser.
  if (url.pathname.includes("/chart-img/")) return;
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.href.startsWith(HOME)) return;
  if (request.mode === "navigate") {
    // Rede primeiro, para apanhar versões novas.
    event.respondWith(fetch(request).then((r) => save(HOME, r)).catch(async () => (await caches.match(HOME)) ?? Response.error()));
  } else if (url.href === CHARTS || url.href === KNOWN) {
    // Rede primeiro também aqui: os mapas novos aparecem logo, e sem rede fica a última lista.
    event.respondWith(fetch(request).then((r) => save(url.href, r)).catch(async () => (await caches.match(url.href)) ?? Response.error()));
  } else if (/\/(assets|icons)\//.test(url.pathname)) {
    // Só o que muda de nome em cada versão. O código servido pelo "npm run dev" nunca pode ficar guardado.
    // ignoreVary: o servidor pode responder "Vary: Origin" e a cópia não seria encontrada.
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request).then((r) => save(request, r))));
  }
});
