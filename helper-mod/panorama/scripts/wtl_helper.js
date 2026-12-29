"use strict";
// WTL Helper: сообщает лаунчеру на этом же ПК, что матч начался (таймер дошёл до 0:01).
// Основано на Deadlock Match Overlay (c) 2026 victorblino, лицензия MIT (LICENSE-DMO.txt).
// Только читает интерфейс и ничего не нажимает.
(function () {
    var URL = "http://127.0.0.1:47800/helper/match?match_id=";
    var root = $.GetContextPanel();
    var sent = "", seen = "", seenAt = 0, clock = null;

    function valid(p) { try { return !!(p && p.IsValid && p.IsValid()); } catch (e) { return false; } }

    function matchId() {
        var label = root.FindChildTraverse("ClientServerDebugStats");
        if (!valid(label)) return "";
        var id = "";
        try { id = String($.Localize("{s:match_id}", label) || ""); } catch (e) {}
        if (!/^[1-9]\d*$/.test(id)) {
            var m = /MATCH:\s*(\d+)/.exec(String(label.text || ""));
            id = m && m[1] !== "0" ? m[1] : "";
        }
        return id;
    }

    // таймер матча: надпись вида 0:01 в панели, в имени которой есть time или clock
    function findClock(panel, depth) {
        if (!valid(panel) || depth > 14) return null;
        var near = String(panel.id || "") + " " + String(panel.GetParent() ? panel.GetParent().id : "");
        if (/^\d{1,2}:\d\d$/.test(String(panel.text || "")) && /time|clock/i.test(near)) return panel;
        var kids = panel.Children();
        for (var i = 0; i < kids.length; i++) {
            var hit = findClock(kids[i], depth + 1);
            if (hit) return hit;
        }
        return null;
    }

    function seconds() {
        if (!valid(clock)) {
            var top = root;
            while (top.GetParent()) top = top.GetParent();
            clock = findClock(top, 0);
            if (clock) $.Msg("[WTL] clock: " + clock.id + " / " + clock.GetParent().id);
        }
        if (!clock) return -1;
        var m = /^(\d+):(\d\d)$/.exec(String(clock.text || ""));
        return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
    }

    function send(id) {
        $.Msg("[WTL] match " + id);
        var view = $.CreatePanel("CitadelHTMLPanel", root, "");
        view.hittest = false;
        view.style.width = "1px";
        view.style.height = "1px";
        view.style.opacity = "0";
        view.SetURL(URL + id);
        $.Schedule(10, function () { if (valid(view)) view.DeleteAsync(0); });
    }

    function tick() {
        if (!valid(root)) return;
        var id = matchId();
        var now = Date.now() / 1000;
        if (!id) { seen = ""; clock = null; }
        else if (id !== sent) {
            if (id !== seen) { seen = id; seenAt = now; }
            var s = seconds();
            // если таймер найти не удалось, сообщаем через две минуты, чтобы не промолчать совсем
            if (s >= 1 || (s < 0 && now - seenAt > 120)) { sent = id; send(id); }
        }
        $.Schedule(0.5, tick);
    }
    $.Schedule(1, tick);
})();
