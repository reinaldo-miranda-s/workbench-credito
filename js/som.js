'use strict';

// Som curto de aviso (dois toques, menos de meio segundo), gerado pelo próprio navegador:
// não há arquivo de áudio. O navegador só deixa tocar som numa aba depois de um gesto da
// pessoa nela; por isso o som é preparado no primeiro clique ou tecla.

var Som = (function () {
  let contexto = null;

  function preparar() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!contexto) contexto = new Audio();
    if (contexto.state === 'suspended') contexto.resume();
  }

  function tocar() {
    if (!contexto) return;
    const agora = contexto.currentTime;
    [[880, 0], [1320, 0.12]].forEach(([frequencia, atraso]) => {
      const oscilador = contexto.createOscillator();
      const volume = contexto.createGain();
      oscilador.type = 'sine';
      oscilador.frequency.value = frequencia;
      volume.gain.setValueAtTime(0.0001, agora + atraso);
      volume.gain.exponentialRampToValueAtTime(0.15, agora + atraso + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, agora + atraso + 0.25);
      oscilador.connect(volume).connect(contexto.destination);
      oscilador.start(agora + atraso);
      oscilador.stop(agora + atraso + 0.3);
    });
  }

  return { preparar, tocar };
})();
