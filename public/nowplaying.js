'use strict';
// Выезжающая карточка «сейчас играет»: крутящийся диск с превью, название и раздел.
(() => {
  const box = document.createElement('div');
  box.id = 'np';
  box.setAttribute('role', 'status');
  box.innerHTML = '<div class="np-disc"><img alt=""></div><div class="np-text"><b></b><small></small></div>';
  document.body.appendChild(box);
  const img = box.querySelector('img');
  let timer = 0;
  let last = null;
  function show(d) {
    const i = d.hero ? { title: d.name, cat: null, cover: '' } : Tracks.info(d.name);
    box.querySelector('b').textContent = i.title;
    box.querySelector('small').textContent = i.cat ? i.cat[LANG] : d.hero ? 'Cranefly' : 'WhatTheLock';
    img.onerror = () => { img.onerror = null; img.src = 'art/logo.webp'; };
    img.src = i.cover || d.cover || 'art/logo.webp';
    box.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => box.classList.remove('show'), 5000);
  }
  addEventListener('wtl-track', (e) => { last = e.detail; show(last); });
  // щелчок по названию песни показывает карточку ещё раз
  document.getElementById('m-name').addEventListener('click', () => { if (last) show(last); });
})();
