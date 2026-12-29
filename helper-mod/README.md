# WTL Helper

Мод для Deadlock: когда таймер матча доходит до 0:01, сообщает лаунчеру на этом ПК, а тот — телефону.
Основан на [Deadlock Match Overlay](https://github.com/victorblino/deadlock-match-overlay-mod) (MIT, см. LICENSE-DMO.txt).
**В игре пока не проверялся.**

## Сборка (Reduced CSDK 13, Windows или виртуалка)
1. Запусти `csdkcfg.exe`, создай аддон `wtl_helper`.
2. Скопируй папку `panorama` в `content/citadel_addons/wtl_helper/`.
3. Нажми **Compile All Assets**. Результат появится в `game/citadel_addons/wtl_helper/`.
4. **Create VPK**, назови файл `pak99_dir.vpk`.

## Попробовать без редактора на Linux (Wine/Proton, не проверено)
    cd <CSDK>/game/bin_tools/win64   # папка, где лежит resourcecompiler.exe
    wine resourcecompiler.exe -r -i "<CSDK>/content/citadel_addons/wtl_helper/panorama/*"

## Установка и проверка
1. Положи `pak99_dir.vpk` в `Deadlock/game/citadel/addons/`. Мод Deadlock Match Overlay и другие моды,
   меняющие `citadel_hud_and_db_overlay`, вместе с этим не работают.
2. В лаунчере включи «Телефон» и подключи телефон.
3. Добавь игре параметр запуска `-condebug` и зайди в матч.
4. Если уведомления нет, пришли из `game/citadel/console.log` строки с `[WTL]`.

Если игра обновилась и интерфейс сломался, убери мод: его нужно пересобрать по новому файлу интерфейса.
