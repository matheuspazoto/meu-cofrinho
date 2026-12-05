/* Service worker do Meu Cofrinho.
   - A página: tenta a internet primeiro (para pegar atualizações) e usa a cópia guardada se estiver sem sinal.
   - Ícones e manifesto: usa a cópia guardada.
   - Fontes do Google: guarda depois da primeira vez, para funcionarem sem internet. */
const VERSAO = 'meu-cofrinho-v2';
const FONTES = 'meu-cofrinho-fontes';
const ARQUIVOS = ['./', './index.html', './manifest.json', './config.js', './icone-180.png', './icone-192.png', './icone-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes
        .filter((n) => n.startsWith('meu-cofrinho-') && n !== VERSAO && n !== FONTES)
        .map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

function daRede(req, limite) {
  return new Promise((ok, falha) => {
    const t = setTimeout(falha, limite);
    fetch(req).then((r) => { clearTimeout(t); ok(r); }, (e) => { clearTimeout(t); falha(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Abrir o app: internet primeiro (até 4 s), senão a cópia guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      daRede(req, 4000)
        .then((r) => {
          if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put('./index.html', copia)); }
          return r;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Fontes do Google: usa a guardada e atualiza por trás.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.open(FONTES).then((c) => c.match(req).then((salvo) => {
      const rede = fetch(req).then((r) => {
        if (r.ok || r.type === 'opaque') c.put(req, r.clone());
        return r;
      }).catch(() => salvo);
      return salvo || rede;
    })));
    return;
  }

  // config.js: internet primeiro, para uma troca valer na hora.
  if (url.origin === self.location.origin && url.pathname.endsWith('/config.js')) {
    event.respondWith(daRede(req, 4000)
      .then((r) => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); } return r; })
      .catch(() => caches.match(req)));
    return;
  }

  // Arquivos do próprio app: cópia guardada primeiro.
  if (url.origin === self.location.origin) {
    event.respondWith(caches.match(req).then((salvo) => salvo || fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
      return r;
    })));
  }
});
