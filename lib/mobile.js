'use strict';
// Мини-лаунчер на телефоне: что можно делать с ПК. Сюда попадают только после проверки кода
// (по Wi-Fi ключ телефона, через интернет зашифрованная сессия Bolthole).
const install = require('./install');
const mods = require('./mods');

const card = (m) => ({ id: m.id, name: m.name, author: m.author, image: m.image, category: m.category, nsfw: m.nsfw });

function createApi(events) {
  return async (method, pathname, query, body) => {
    try {
      if (method === 'GET' && pathname === '/m/state') {
        const list = await install.installedList();
        const jobs = install.listJobs().slice(0, 5).map((j) => ({ id: j.id, name: j.name, stage: j.stage, done: j.done, total: j.total }));
        return [200, {
          ...events(query.has('since') ? Number(query.get('since')) : null),
          found: list.found, jobs,
          mods: list.items.map((m) => ({ id: m.id, name: m.name, file: m.file, disabled: Boolean(m.disabled), thumb: m.thumb || '' })),
        }];
      }
      if (method === 'GET' && pathname === '/m/search') {
        const d = await mods.list({ q: String(query.get('q') || '').slice(0, 80), page: Math.min(50, parseInt(query.get('page'), 10) || 1), per: 20 });
        return [200, { items: (d.items || d.mods || []).map(card).filter((m) => !m.nsfw) }];
      }
      if (method === 'POST' && pathname === '/m/install') return [200, { job: await install.start(Number(body.id) || 0, 0) }];
      if (method === 'POST' && pathname === '/m/toggle') return [200, install.setEnabled(Number(body.id) || 0, String(body.file || ''), body.enabled === true)];
      if (method === 'POST' && pathname === '/m/remove') return [200, install.uninstall(Number(body.id) || 0, String(body.file || ''))];
      return [404, { error: 'not_found' }];
    } catch (e) {
      return [400, { error: e.msg || e.message }];
    }
  };
}

module.exports = { createApi };
