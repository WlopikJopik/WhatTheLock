'use strict';
// помощник для ntfy.test.js: второй лаунчер в отдельном процессе
if (process.send) {
  const link = require('../lib/link');
  process.on('message', async ({ cmd, arg }) => {
    if (cmd === 'on') { link.setOn(true); link.setName('Боб'); return process.send(true); }
    if (cmd === 'host') { const end = Date.now() + 15000; return process.send(await link.host(arg, () => Date.now() < end, { every: 200 })); }
    if (cmd === 'poll') { await link.poll(); return process.send(link.state()); }
    if (cmd === 'decline') { await link.answer(arg, false); return process.send(true); }
    return process.send(null);
  });
}
