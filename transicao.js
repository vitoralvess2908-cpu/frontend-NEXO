// Transição entre páginas.
// Com View Transitions (Chrome/Edge/Safari recentes) o CSS faz tudo sozinho.
// Nos demais navegadores, este script faz um fade-out antes de trocar de página.

const suportaViewTransition = "CSSViewTransitionRule" in window;

if (!suportaViewTransition) {
  document.documentElement.classList.add("fallback-transicao");

  // Links normais (<a href>) do mesmo site passam pelo fade-out
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;

    // Deixa o navegador agir normalmente em novas abas, Ctrl+clique, downloads...
    if (
      e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey ||
      link.target === "_blank" || link.hasAttribute("download")
    ) return;

    const url = new URL(link.href, window.location.href);

    // Só intercepta navegação entre páginas do mesmo site (ignora âncoras da própria página)
    const mesmoSite = url.origin === window.location.origin;
    const mesmaPagina = url.pathname === window.location.pathname && url.hash;
    if (!mesmoSite || mesmaPagina) return;

    e.preventDefault();
    irPara(url.href);
  });

  // Voltar/avançar do navegador pode restaurar a página do cache já "apagada":
  // aqui garantimos que ela reapareça.
  window.addEventListener("pageshow", () => {
    document.documentElement.classList.remove("saindo");
  });
}

// Use no lugar de window.location.href = "..." nos seus scripts.
// Com suporte nativo, navega direto (o CSS cuida da animação).
function irPara(url) {
  if (suportaViewTransition) {
    window.location.href = url;
    return;
  }

  document.documentElement.classList.add("saindo");
  setTimeout(() => {
    window.location.href = url;
  }, 200); // mesma duração do fade-out no CSS
}