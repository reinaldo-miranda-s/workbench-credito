'use strict';

// Fotos dos perfis. Os perfis com conta têm uma foto padrão em assets/perfis; os outros, uma
// ilustração desenhada aqui. A pessoa pode trocar pela sua pelo menu da conta. A foto escolhida é
// reduzida para 128 x 128 e guardada no navegador, numa chave só dela: assim as outras abas
// também a veem, e o espaço dos pedidos e anexos não é disputado por imagem grande.

var Fotos = (function () {
  const CHAVE = 'workbench-credito:fotos';
  const TIPOS = ['image/png', 'image/jpeg', 'image/webp'];
  const LADO = 128;

  // fundo, pele, cabelo, roupa e o corte do cabelo.
  const DESENHO = {
    'COM-01': ['#fde2e2', '#f1c27d', '#3b2a20', '#ec0000', 'curto'],
    'COM-02': ['#e3ecfb', '#8d5524', '#1b1b1b', '#1f4fa3', 'longo'],
    'COM-03': ['#f3e8d8', '#ffdbac', '#a0522d', '#6b4f2a', 'coque'],
    'RIS-01': ['#e6f4ea', '#e0ac69', '#5a3a1e', '#2e7d4f', 'coque'],
    'RIS-02': ['#fff1d6', '#c68642', '#2b2b2b', '#8a5a00', 'cacheado'],
    'GES-01': ['#ece6f7', '#ffdbac', '#9e9e9e', '#4b3b8f', 'curto'],
  };
  const PADRAO = ['#ececf0', '#d9b38c', '#4a4a4a', '#636366', 'curto'];

  // Foto padrão de cada perfil com conta de acesso.
  const FOTO_PADRAO = {
    'COM-01': 'assets/perfis/com-01.jpg',
    'COM-02': 'assets/perfis/com-02.jpg',
    'RIS-01': 'assets/perfis/ris-01.jpg',
    'RIS-02': 'assets/perfis/ris-02.jpg',
    'GES-01': 'assets/perfis/ges-01.jpg',
  };
  const padrao = (perfil) => FOTO_PADRAO[perfil] || ilustracao(perfil);

  function ilustracao(perfil) {
    const [fundo, pele, cabelo, roupa, corte] = DESENHO[perfil] || PADRAO;
    const atras = corte === 'longo' ? `<path d="M17 30c0-12 7-19 15-19s15 7 15 19v18H17z" fill="${cabelo}"/>` : '';
    const topo = {
      curto: `<path d="M20 27c0-9 5-14 12-14s12 5 12 14c-3-5-7-7-12-7s-9 2-12 7z" fill="${cabelo}"/>`,
      longo: `<path d="M20 27c0-9 5-14 12-14s12 5 12 14c-4-4-8-6-12-6s-8 2-12 6z" fill="${cabelo}"/>`,
      coque: `<circle cx="32" cy="12" r="5" fill="${cabelo}"/><path d="M20 27c0-9 5-14 12-14s12 5 12 14c-3-5-7-7-12-7s-9 2-12 7z" fill="${cabelo}"/>`,
      cacheado: [[22, 20], [27, 15], [33, 14], [39, 16], [43, 21], [21, 26], [43, 27]]
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="${cabelo}"/>`).join(''),
    }[corte];
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
      `<rect width="64" height="64" fill="${fundo}"/>${atras}` +
      `<path d="M10 64c2-12 11-18 22-18s20 6 22 18z" fill="${roupa}"/>` +
      `<rect x="27" y="37" width="10" height="11" rx="3" fill="${pele}"/>` +
      `<circle cx="32" cy="28" r="12" fill="${pele}"/>${topo}` +
      '<circle cx="27.5" cy="29" r="1.4" fill="#2b2b2b"/><circle cx="36.5" cy="29" r="1.4" fill="#2b2b2b"/>' +
      '<path d="M28 34c2 2 6 2 8 0" stroke="#2b2b2b" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  function escolhidas(storage) {
    if (!storage) return {};
    try {
      const lidas = JSON.parse(storage.getItem(CHAVE) || '{}');
      return lidas && typeof lidas === 'object' ? lidas : {};
    } catch (erro) {
      return {};
    }
  }

  // A foto de cada perfil: a escolhida, se houver, senão a padrão.
  function todas(storage, perfis) {
    const proprias = escolhidas(storage);
    const fotos = {};
    for (const perfil of perfis) {
      const propria = proprias[perfil];
      fotos[perfil] = typeof propria === 'string' && propria.startsWith('data:image/jpeg') ? propria : padrao(perfil);
    }
    return fotos;
  }

  const temPropria = (storage, perfil) => typeof escolhidas(storage)[perfil] === 'string';

  // Devolve { erro } ou { ok }. Falta de espaço não quebra nada: a foto só não é guardada.
  function gravar(storage, perfil, foto) {
    if (!storage) return { erro: 'Este navegador não está deixando gravar: a foto não pode ser guardada.' };
    const proprias = escolhidas(storage);
    if (foto) proprias[perfil] = foto;
    else delete proprias[perfil];
    try {
      storage.setItem(CHAVE, JSON.stringify(proprias));
      return { ok: true };
    } catch (erro) {
      return { erro: 'Não houve espaço para guardar a foto neste navegador.' };
    }
  }

  // Recorta o centro da imagem num quadrado e reduz para 128 x 128, em JPEG.
  async function reduzir(arquivo) {
    if (!arquivo || !TIPOS.includes(arquivo.type)) return { erro: 'Escolha uma imagem PNG, JPG ou WebP.' };
    if (arquivo.size > 5 * 1024 * 1024) return { erro: arquivo.name + ' passa de 5 MB. Escolha uma imagem menor.' };
    try {
      const imagem = await createImageBitmap(arquivo);
      const lado = Math.min(imagem.width, imagem.height);
      const tela = document.createElement('canvas');
      tela.width = LADO;
      tela.height = LADO;
      tela.getContext('2d').drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
      return { foto: tela.toDataURL('image/jpeg', 0.85) };
    } catch (erro) {
      return { erro: 'Não foi possível ler ' + arquivo.name + '. Escolha outra imagem.' };
    }
  }

  return { CHAVE, ilustracao, padrao, todas, temPropria, gravar, reduzir };
})();
