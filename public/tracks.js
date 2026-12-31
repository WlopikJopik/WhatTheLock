'use strict';
// Встроенные песни: как называются и из какого раздела. Ключ — имя файла в playlist/.
// cover — превью для диска (путь внутри public/); пока пусто, на диске логотип WTL.
const Tracks = (() => {
  const CATS = [
    { id: 'game', ru: 'В игре', en: 'In game' },
    { id: 'uuig', ru: 'UUIG: не используется в игре', en: 'UUIG: unused in game' },
    { id: 'obsolete', ru: 'Obsolete: старые версии', en: 'Obsolete: old versions' },
    { id: 'valve', ru: 'By Valve: зимние, вышли на стримингах', en: 'By Valve: winter, on streaming' },
  ];
  const LIST = {
    'Character Select.opus': ['Character Select', 'game'],
    'Curiosity Shop.opus': ['Curiosity Shop', 'game'],
    'Deadlock Theme.opus': ['Deadlock Theme', 'game'],
    'Hideout.opus': ['Hideout', 'game'],
    'Item-Draft_SB_.opus': ['Make Your Choice', 'game'],
    'Time-Is-Running-Out__SB_.opus': ['Time Is Running Out!', 'game'],
    'Preparing To Ritual.opus': ['Preparing to the Ritual', 'game'],
    'Ranked-Up_.opus': ['Ranked Up', 'game'],
    'Rift-capture-blocked.opus': ['Rift Capture Blocked', 'game'],
    'Rift-capture-contest.opus': ['Rift Capture Contest', 'game'],
    'Searching For Match.opus': ['Searching for Match', 'game'],
    'Soul Urn Delivery.opus': ['Soul Urn Delivery', 'game'],
    'Weakened Patorn.opus': ['Weakened Patron', 'game'],
    'UUIG ACuriosity shop.opus': ['Alternate Curiosity Shop', 'uuig'],
    'UUIG Teleporter.opus': ['Teleporter Song (UU version)', 'uuig'],
  };
  function info(file) {
    const hit = LIST[file];
    return { title: hit ? hit[0] : String(file || '').replace(/\.[^.]+$/, ''), cat: CATS.find((c) => c.id === (hit && hit[1])) || null, cover: (hit && hit[2]) || '' };
  }
  return { CATS, LIST, info };
})();
if (typeof module !== 'undefined') module.exports = Tracks;
