'use strict';
// Запуск и закрытие Deadlock
const fs = require('fs');
const { execFile } = require('child_process');
const { net } = require('./util');
const sys = require('./system');
const { InstallError } = require('./install');

const fail = (msg) => new InstallError('game', msg); // сервер отдаст текст как есть

const EXES = ['deadlock.exe', 'project8.exe'];
const RUNNING_RE = /^"(deadlock|project8)\.exe"/im;

const defaultRun = (cmd, args) => new Promise((resolve, reject) => execFile(cmd, args,
  { windowsHide: true, timeout: 15000, maxBuffer: 1 << 24 }, (e, out) => (e ? reject(e) : resolve(out))));
const linux = process.platform === 'linux';

// вынесено в объект, чтобы тесты могли подменить Windows-команды
const os = {
  supported: sys.isWin || linux,
  run: defaultRun,
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
};

// Linux: игра идёт через Proton, процесс называется deadlock.exe (имя в /proc обрезается до 15 символов)
const NAME_RE = /^(deadlock|project8)(\.exe)?$/i;
// первый аргумент — путь к игре (под Proton вида Z:\\…\\deadlock.exe); обёртки Steam, где путь идёт позже, не считаем
const isGameCmd = (cmdline) => /(^|[\\/])(deadlock|project8)\.exe$/i.test(String(cmdline).split('\0')[0]);
// Из песочницы Flatpak чужих процессов не видно: /proc читает команда на самой системе
const HOST_PS = `for p in /proc/[0-9]*; do printf '%s\\t%s\\t%s\\n' "\${p#/proc/}" "$(cat $p/comm 2>/dev/null)" "$(head -z -n1 $p/cmdline 2>/dev/null | tr -d '\\0')"; done`;
const onHost = (args) => defaultRun('flatpak-spawn', ['--host', ...args]);
const isGame = (comm, cmdline) => NAME_RE.test(comm.replace(/\.ex$/i, '.exe')) || isGameCmd(cmdline);
const parseHostPs = (out) => String(out).split('\n').flatMap((line) => {
  const [pid, comm = '', cmd = ''] = line.split('\t');
  return /^\d+$/.test(pid) && isGame(comm, cmd) ? [Number(pid)] : [];
});
async function linuxPids() {
  if (process.env.FLATPAK_ID) return parseHostPs(await onHost(['sh', '-c', HOST_PS]).catch(() => ''));
  const pids = [];
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const comm = fs.readFileSync(`/proc/${d}/comm`, 'utf8').trim();
      // игра на Source 2 переименовывает главный поток, поэтому смотрим и на запущенный файл
      if (isGame(comm, fs.readFileSync(`/proc/${d}/cmdline`, 'utf8'))) pids.push(Number(d));
    } catch { /* процесс уже завершился */ }
  }
  return pids;
}
const nativeLinux = () => linux && os.run === defaultRun;

const isRunning = async () => (nativeLinux() ? (await linuxPids()).length > 0 : RUNNING_RE.test(await os.run('tasklist', ['/NH', '/FO', 'CSV'])));

async function status() {
  return os.supported ? { supported: true, running: await isRunning() } : { supported: false, running: false };
}

async function start() {
  if (!os.supported) throw fail('Запуск игры работает только на Windows и Linux');
  if (await isRunning()) return { running: true };
  await net.openUrl(`steam://rungameid/${sys.DOC_APPID}`); // Steam сам запустится, если закрыт
  return { running: false };
}

const kill = async (force) => {
  if (nativeLinux()) {
    const signal = force ? 'SIGKILL' : 'SIGTERM';
    for (const pid of await linuxPids()) {
      try {
        if (process.env.FLATPAK_ID) await onHost(['kill', '-s', signal.slice(3), String(pid)]);
        else process.kill(pid, signal);
      } catch { /* уже закрыт */ }
    }
    return;
  }
  for (const exe of EXES) await os.run('taskkill', [...(force ? ['/F'] : []), '/IM', exe]).catch(() => {});
};

// сначала просим игру закрыться, через несколько секунд завершаем принудительно
async function stop() {
  if (!os.supported) throw fail('Закрытие игры работает только на Windows и Linux');
  await kill(false);
  for (let i = 0; i < 6 && (await isRunning()); i++) await os.wait(1000);
  if (await isRunning()) {
    await kill(true);
    await os.wait(1000);
    if (await isRunning()) throw fail('Не удалось закрыть Deadlock');
  }
  return { running: false };
}

module.exports = { status, start, stop, os, isGameCmd, parseHostPs, HOST_PS };
