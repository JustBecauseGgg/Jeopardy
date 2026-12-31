/*
  ============================================================================
  «СВОЯ ИГРА • НОВОГОДНИЙ ТУРНИР» — горячие клавиши (отдельный файл)
  ============================================================================

  КЛАВИШИ (работают в английской и русской раскладке):

    На стартовой заставке:
      любая клавиша       — закрыть заставку и открыть Раунд 1
                            (кроме системных F1–F12 вроде F5 и F12,
                            одиночных Shift/Ctrl/Alt и сочетаний с Ctrl/Alt/Meta)

    На игровом поле:
      1 / 2 / 3           — Раунд 1 / Раунд 2 / Супер-финал
      Enter / Пробел      — открыть вопрос, на котором сейчас фокус
      Стрелки, Home, End  — переход по ячейкам поля
      X  (или Ч)          — убрать / вернуть тему супер-финала под фокусом
      R  (или К)          — начать игру заново (с подтверждением через confirm)
      F  (или А)          — полноэкранный режим

    Когда открыт вопрос или ответ:
      Пробел / Enter      — показать правильный ответ
      Esc / Backspace     — вернуться на игровое поле (вопрос будет сыгран)
      M  (или Ь)          — пауза / воспроизведение видео (если оно есть)
      R  (или К)          — начать игру заново (с подтверждением через confirm)

  Почему работают обе раскладки:
    Для буквенных клавиш мы проверяем event.code (физическая клавиша) и
    дополнительно event.key (латинскую и кириллическую букву). Поэтому R и К,
    M и Ь, X и Ч, F и А срабатывают независимо от выбранной раскладки.
    Сочетания с Ctrl / Alt / Meta не перехватываются (Ctrl+R = перезагрузка).
  ============================================================================
*/
(function initQuizKeyboard() {
  "use strict";

  const app = window.QuizApp;
  if (!app) return;

  const CODE_MAP = {
    space: ["Space"],
    enter: ["Enter", "NumpadEnter"],
    escape: ["Escape"],
    backspace: ["Backspace"],
    video: ["KeyM"],
    reset: ["KeyR"],
    remove: ["KeyX"],
    fullscreen: ["KeyF"],
    digit1: ["Digit1", "Numpad1"],
    digit2: ["Digit2", "Numpad2"],
    digit3: ["Digit3", "Numpad3"]
  };

  const KEY_MAP = {
    space: [" ", "spacebar"],
    enter: ["enter"],
    escape: ["escape", "esc"],
    backspace: ["backspace"],
    video: ["m", "ь"],
    reset: ["r", "к"],
    remove: ["x", "ч"],
    fullscreen: ["f", "а"],
    digit1: ["1"],
    digit2: ["2"],
    digit3: ["3"]
  };

  const NAV_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];

  // Одиночные клавиши-модификаторы не закрывают заставку.
  const SPLASH_IGNORE_KEYS = [
    "Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock", "OS", "ContextMenu"
  ];

  /**
   * «Системные» клавиши, нажатие которых не должно закрывать заставку:
   * F1–F12 (F5 — обновление страницы, F11 — полный экран, F12 — инструменты
   * разработчика) и одиночные модификаторы.
   */
  function isSplashSystemKey(event) {
    const key = String(event.key || "");
    if (SPLASH_IGNORE_KEYS.indexOf(key) !== -1) return true;
    return /^F([1-9]|1[0-2])$/.test(key);
  }

  /**
   * Проверяет, соответствует ли событие действию.
   * Сначала смотрим на физическую клавишу (event.code), затем — на символ
   * (event.key) в латинице и кириллице.
   */
  function isAction(event, action) {
    if (event.code && CODE_MAP[action].indexOf(event.code) !== -1) return true;
    const key = String(event.key || "").toLowerCase();
    return KEY_MAP[action].indexOf(key) !== -1;
  }

  function isTypingTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function consume(event) {
    event.preventDefault();
  }

  function isBoardItem(el) {
    return Boolean(el && el instanceof Element && el.matches("#board [data-row][data-col]:not(:disabled)"));
  }

  function boardItems() {
    return Array.from(document.querySelectorAll("#board [data-row][data-col]:not(:disabled)"));
  }

  function focusItem(item) {
    if (!item) return false;
    item.focus({ preventScroll: true });
    return true;
  }

  function rowOf(el) { return Number(el.dataset.row); }
  function colOf(el) { return Number(el.dataset.col); }

  /**
   * Переход по сетке поля стрелками, Home и End.
   * Возвращает true, если клавиша относится к навигации (её нужно погасить).
   */
  function moveBoardFocus(event) {
    const key = event.key;
    if (NAV_KEYS.indexOf(key) === -1) return false;

    const items = boardItems();
    if (items.length === 0) return true;

    const active = document.activeElement;
    const current = isBoardItem(active) ? active : null;

    // Фокус ещё не на ячейке (например, после сброса или клика мимо):
    // стрелки вправо/вниз и End ведут к последней доступной ячейке,
    // стрелки влево/вверх и Home — к первой.
    if (!current) {
      if (key === "ArrowLeft" || key === "ArrowUp" || key === "Home") {
        return focusItem(items[0]) || true;
      }
      return focusItem(items[items.length - 1]) || true;
    }

    const row = rowOf(current);
    const col = colOf(current);
    const reversed = items.slice().reverse();
    let target = null;

    if (key === "ArrowRight") {
      target = items.find((el) => rowOf(el) === row && colOf(el) > col);
    } else if (key === "ArrowLeft") {
      target = reversed.find((el) => rowOf(el) === row && colOf(el) < col);
    } else if (key === "ArrowDown") {
      target = items.find((el) => colOf(el) === col && rowOf(el) > row);
    } else if (key === "ArrowUp") {
      target = reversed.find((el) => colOf(el) === col && rowOf(el) < row);
    } else if (key === "Home") {
      target = items.find((el) => rowOf(el) === row);
    } else if (key === "End") {
      target = reversed.find((el) => rowOf(el) === row);
    }

    if (target) focusItem(target);
    return true;
  }

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented) return;
    if (event.repeat) return;
    if (isTypingTarget(event.target)) return;

    // -----------------------------------------------------------------------
    // 0. Открыта стартовая заставка: её закрывает любая клавиша, кроме
    //    системных (F5, F12 и т. п.) и браузерных сочетаний с Ctrl/Alt/Meta.
    // -----------------------------------------------------------------------
    if (app.isSplashVisible()) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isSplashSystemKey(event)) return;
      consume(event);
      app.dismissSplash();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const active = document.activeElement;

    // -----------------------------------------------------------------------
    // 1. Открыт экран вопроса или ответа
    // -----------------------------------------------------------------------
    if (app.isQuestionOpen()) {
      if (isAction(event, "escape") || isAction(event, "backspace")) {
        consume(event);
        app.closeQuestion();
        return;
      }

      // Перезапуск игры доступен и с экрана вопроса — confirm защищает от случайности.
      if (isAction(event, "reset")) {
        consume(event);
        app.requestReset();
        return;
      }

      if (isAction(event, "video")) {
        consume(event);
        app.toggleVideo();
        return;
      }

      if (isAction(event, "space") || isAction(event, "enter")) {
        // Если фокус оказался на самом видео, не мешаем его встроенным
        // элементам управления: там Пробел сам переключает воспроизведение.
        if (active && active.tagName === "VIDEO") return;
        consume(event);
        app.revealAnswer();
        return;
      }

      return;
    }

    // -----------------------------------------------------------------------
    // 2. Открыто игровое поле
    // -----------------------------------------------------------------------
    if (isAction(event, "digit1")) {
      consume(event);
      app.setStage(0);
      return;
    }
    if (isAction(event, "digit2")) {
      consume(event);
      app.setStage(1);
      return;
    }
    if (isAction(event, "digit3")) {
      consume(event);
      app.setStage(2);
      return;
    }

    if (isAction(event, "reset")) {
      consume(event);
      app.requestReset();
      return;
    }

    if (isAction(event, "remove")) {
      const card = active instanceof Element
        ? active.closest("#board .final-card:not(:disabled)")
        : null;
      if (card) {
        consume(event);
        app.toggleRemoved(Number(card.dataset.topic));
      }
      return;
    }

    if (isAction(event, "fullscreen")) {
      consume(event);
      app.toggleFullscreen();
      return;
    }

    if (moveBoardFocus(event)) consume(event);
  });
})();
