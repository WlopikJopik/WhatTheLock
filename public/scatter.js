'use strict';
// «Рассыпать интерфейс»: всё падает вниз, потом приходит строитель и чинит. Использует $, t
(() => {
  const PARTS = '.view.on .panel,.nav,.brand,.srow,.crumb,.help,.view.on h1,.view.on h2,.view.on p,.view.on .pill,.view.on .search,.view.on .player>*,.view.on #lockbox,.view.on .tcard,.view.on .setrow,.view.on #heroart,.view.on .mc';
  let busy = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // звук стройки делаем сами: удары молотка и визг дрели
  function sound(seconds) {
    const AC = window.AudioContext;
    if (!AC) return () => {};
    const ac = new AC();
    const out = ac.createGain();
    out.gain.value = 0.25;
    out.connect(ac.destination);
    const noise = ac.createBuffer(1, ac.sampleRate * 0.12, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.015));
    for (let at = 0; at < seconds; at += 0.34) {
      const n = ac.createBufferSource();
      n.buffer = noise;
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900 + Math.random() * 900;
      n.connect(f).connect(out);
      n.start(ac.currentTime + at);
    }
    for (const at of [0.9, 2.4]) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(140, ac.currentTime + at);
      o.frequency.linearRampToValueAtTime(420, ac.currentTime + at + 0.5);
      g.gain.setValueAtTime(0.12, ac.currentTime + at);
      g.gain.linearRampToValueAtTime(0, ac.currentTime + at + 0.6);
      o.connect(g).connect(out);
      o.start(ac.currentTime + at);
      o.stop(ac.currentTime + at + 0.6);
    }
    return () => ac.close();
  }

  async function scatter() {
    if (busy) return;
    busy = true;
    document.body.classList.add('scattered');
    const parts = [...document.querySelectorAll(PARTS)].filter((el) => el.getClientRects().length && el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().bottom > 0 && !el.parentElement.closest('.fallen')).slice(0, 80);
    const anims = parts.map((el) => {
      el.classList.add('fallen');
      const r = el.getBoundingClientRect();
      const down = Math.max(0, innerHeight - r.bottom - Math.random() * 40);
      const side = (Math.random() - 0.5) * 160;
      const turn = (Math.random() - 0.5) * 130;
      return el.animate([{ translate: '0 0', rotate: '0deg' }, { translate: `${side}px ${down}px`, rotate: `${turn}deg` }],
        { duration: 500 + Math.random() * 600, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' });
    });
    await sleep(3200);

    const man = document.createElement('div');
    man.id = 'builder';
    man.innerHTML = `<small>${t('scBuilder')}</small>👷<i>🔨</i>`;
    // свою картинку строителя можно положить в public/art/builder.webp
    const photo = new Image();
    photo.onload = () => man.replaceChildren(man.querySelector('small'), photo, man.querySelector('i') || '');
    photo.src = 'art/builder.webp';
    document.body.append(man);
    await sleep(50);
    man.style.left = '40%';
    await sleep(1700);
    man.classList.add('work');
    const stop = sound(4);
    for (const a of anims) { await sleep(3000 / anims.length); a.reverse(); }
    await sleep(1200);
    stop();
    man.classList.remove('work');
    man.style.left = '110%';
    anims.forEach((a) => a.cancel());
    parts.forEach((el) => el.classList.remove('fallen'));
    document.body.classList.remove('scattered');
    await sleep(1700);
    man.remove();
    busy = false;
  }
  $('#sc-go').addEventListener('click', scatter);
})();
