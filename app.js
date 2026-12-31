/*
  «Своя игра • Новогодний турнир» — игровая логика.
  Чистый JavaScript без библиотек и сборщиков.

  Экран всего один — на весь браузер. Он либо показывает игровое поле
  (раунд 5×6 или супер-финал 3×3), либо полноэкранный экран вопроса,
  который по Пробелу / Enter плавно сменяется экраном ответа.

  Горячие клавиши живут в отдельном файле keyboard.js и вызывают методы
  объекта window.QuizApp, который создаётся в конце этого файла.
*/
(function initQuizApp() {
  "use strict";

  const DATA = window.QUIZ_DATA;
  const ROUNDS = Array.isArray(DATA && DATA.rounds) ? DATA.rounds : [];
  const FINAL_DATA = DATA && DATA.superfinal;

  const byId = (id) => document.getElementById(id);
  const els = {
    app: byId("app"),
    splash: byId("splashScreen"),
    boardScreen: byId("boardScreen"),
    board: byId("board"),
    questionScreen: byId("questionScreen"),
    qTopic: byId("qTopic"),
    qValue: byId("qValue"),
    qQuestionPanel: byId("qQuestionPanel"),
    qAnswerPanel: byId("qAnswerPanel"),
    qInner: byId("qInner"),
    qMedia: byId("qMedia"),
    qText: byId("qText"),
    qAnswerText: byId("qAnswerText"),
    qLive: byId("qLive")
  };

  if (!DATA || ROUNDS.length < 2 || !FINAL_DATA || !Array.isArray(FINAL_DATA.topics) || !els.board) {
    // Данные не загрузились — сообщаем об этом на странице, а не молча падаем.
    if (els.board) {
      els.board.innerHTML = '<p style="margin:auto;padding:24px;text-align:center;color:#F1C40F;font-family:Manrope,sans-serif;">' +
        "Не удалось загрузить вопросы. Проверьте, что файл <strong>questions.js</strong> подключён и не содержит синтаксических ошибок.</p>";
    }
    return;
  }

  const STAGES = [
    { id: ROUNDS[0].id || "round1", type: "round", data: ROUNDS[0] },
    { id: ROUNDS[1].id || "round2", type: "round", data: ROUNDS[1] },
    { id: FINAL_DATA.id || "superfinal", type: "final", data: FINAL_DATA }
  ];
  const FINAL_STAGE_INDEX = 2;

  const state = {
    stageIndex: 0,
    played: {},
    removed: new Set(),
    /**
     * Открытый вопрос (или null, когда показано игровое поле).
     * @type {null | {
     *   token: number,
     *   stageIndex: number,
     *   topicIndex: number,
     *   questionIndex: number,
     *   isFinal: boolean,
     *   value: number | null,
     *   answerVisible: boolean,
     *   playableVideo: HTMLVideoElement | null
     * }}
     */
    question: null,
    /** Видна ли стартовая заставка (или она ещё плавно исчезает). */
    splashVisible: false
  };
  STAGES.forEach((stage) => { state.played[stage.id] = new Set(); });

  let questionToken = 0;
  let splashTimer = 0;
  /** Длительность плавного исчезновения заставки (совпадает с transition в styles.css). */
  const SPLASH_FADE_MS = 620;

  // -------------------------------------------------------------------------
  // Вспомогательные функции
  // -------------------------------------------------------------------------

  function escapeHTML(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(value) {
    return escapeHTML(value).replace(/\n/g, " ");
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>';
  }

  function fileName(path) {
    const parts = String(path).split(/[\\/]/);
    return parts[parts.length - 1] || String(path);
  }

  function getPlayedSet(stageId) {
    if (!state.played[stageId]) state.played[stageId] = new Set();
    return state.played[stageId];
  }

  function finalPlayedSet() {
    return getPlayedSet(STAGES[FINAL_STAGE_INDEX].id);
  }

  /** Все доступные (не сыгранные) ячейки/карточки текущего поля в порядке DOM. */
  function availableItems() {
    return Array.from(els.board.querySelectorAll("[data-row][data-col]:not(:disabled)"));
  }

  // -------------------------------------------------------------------------
  // Отрисовка игрового поля
  // -------------------------------------------------------------------------

  function renderRoundHTML(stage) {
    const topics = stage.data.topics || [];
    const values = stage.data.values || [];
    const playedSet = getPlayedSet(stage.id);
    let order = 0;
    let html = "";

    // Строки = темы (сверху вниз). В каждой строке: название темы + 5 стоимостей.
    topics.forEach((topic, topicIndex) => {
      html += '<h2 class="topic" style="--i:' + order + '"><span class="topic__title">' +
        escapeHTML(topic.title) + "</span></h2>";
      order += 1;

      values.forEach((value, questionIndex) => {
        const key = topicIndex + "-" + questionIndex;
        const played = playedSet.has(key);
        const label = played
          ? topic.title + ", " + value + ". Вопрос уже сыгран"
          : topic.title + ", " + value + ". Открыть вопрос";

        html += '<button type="button" class="cell' + (played ? " is-played" : "") +
          '" style="--i:' + order + '"' +
          ' data-topic="' + topicIndex + '" data-question="' + questionIndex + '"' +
          ' data-row="' + topicIndex + '" data-col="' + questionIndex + '"' +
          (played ? ' disabled aria-disabled="true"' : "") +
          ' aria-label="' + escapeAttr(label) + '">' +
          '<span class="cell__price">' + escapeHTML(value) + "</span>" +
          "</button>";
        order += 1;
      });
    });

    return html;
  }

  function renderFinalHTML(stage) {
    const topics = stage.data.topics || [];
    const playedSet = finalPlayedSet();
    let html = "";

    topics.forEach((topic, index) => {
      const played = playedSet.has(index);
      const removed = !played && state.removed.has(index);
      const title = topic.title;

      let label;
      if (played) label = title + ". Вопрос уже сыгран";
      else if (removed) label = title + ". Тема убрана. Нажмите, чтобы открыть вопрос";
      else label = title + ". Открыть вопрос";

      html += '<button type="button" class="final-card' +
        (played ? " is-played" : "") + (removed ? " is-removed" : "") +
        '" style="--i:' + index + '"' +
        ' data-topic="' + index + '"' +
        ' data-row="' + Math.floor(index / 3) + '" data-col="' + (index % 3) + '"' +
        (played ? ' disabled aria-disabled="true"' : "") +
        ' aria-label="' + escapeAttr(label) + '">' +
        '<span class="final-card__title">' + escapeHTML(title) + "</span>" +
        "</button>";
    });

    return html;
  }

  function renderBoard(options) {
    const animate = Boolean(options && options.animate);
    const stage = STAGES[state.stageIndex];
    const isFinal = stage.type === "final";

    els.board.className = "board " + (isFinal ? "board--final" : "board--round") + (animate ? " is-entering" : "");
    els.board.setAttribute("aria-label", (stage.data.title || stage.data.tab || "") + " — игровое поле");
    els.board.innerHTML = isFinal ? renderFinalHTML(stage) : renderRoundHTML(stage);
  }

  // -------------------------------------------------------------------------
  // Фокус на игровом поле
  // -------------------------------------------------------------------------

  function focusFirstAvailable(fromEnd) {
    const items = availableItems();
    if (items.length === 0) {
      els.board.focus({ preventScroll: true });
      return false;
    }
    const target = fromEnd ? items[items.length - 1] : items[0];
    target.focus({ preventScroll: true });
    return true;
  }

  function focusFinalCard(topicIndex) {
    const card = els.board.querySelector('.final-card[data-topic="' + topicIndex + '"]');
    if (card) {
      card.focus({ preventScroll: true });
      return true;
    }
    return focusFirstAvailable(false);
  }

  /**
   * После закрытия вопроса переводим фокус на следующую доступную ячейку
   * (следующую по порядку чтения), чтобы можно было сразу продолжать с клавиатуры.
   */
  function focusAfterClose(session) {
    const stage = STAGES[session.stageIndex];
    const cols = session.isFinal ? 3 : ((stage.data.values && stage.data.values.length) || 5);
    // В раундах номер в порядке чтения — это строка×5 + столбец,
    // а в супер-финале тема уже пронумерована по порядку карточек (0…8).
    const playedIndex = session.isFinal
      ? session.topicIndex
      : session.topicIndex * cols + session.questionIndex;
    const items = availableItems();

    const next = items.find((item) => {
      const index = Number(item.dataset.row) * cols + Number(item.dataset.col);
      return index > playedIndex;
    }) || items[0];

    if (next) {
      next.focus({ preventScroll: true });
      return true;
    }
    els.board.focus({ preventScroll: true });
    return false;
  }

  // -------------------------------------------------------------------------
  // Стартовая заставка
  // -------------------------------------------------------------------------

  /**
   * Показать полноэкранную заставку «Своя игра». Пока она на экране,
   * приложение недоступно (inert + aria-hidden), а снег рисуется поверх неё.
   */
  function showSplash() {
    if (!els.splash) return false;

    window.clearTimeout(splashTimer);
    splashTimer = 0;
    state.splashVisible = true;

    // Снимаем фокус с поля до того, как приложение станет inert и aria-hidden.
    const active = document.activeElement;
    if (active && active !== document.body && typeof active.blur === "function") active.blur();

    els.splash.hidden = false;
    els.splash.classList.remove("is-hiding");
    document.body.classList.add("is-splashing");
    if (els.app) {
      els.app.setAttribute("inert", "");
      els.app.setAttribute("aria-hidden", "true");
    }
    return true;
  }

  /**
   * Закрыть заставку по любой клавише: она плавно растворяется, открывая
   * игровое поле Раунда 1, а фокус возвращается на первую доступную ячейку.
   */
  function dismissSplash() {
    if (!state.splashVisible || !els.splash) return false;
    state.splashVisible = false;

    els.splash.classList.add("is-hiding");
    if (els.app) {
      els.app.removeAttribute("inert");
      els.app.removeAttribute("aria-hidden");
    }
    if (!state.question) focusFirstAvailable(false);

    const reducedMotion = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.clearTimeout(splashTimer);
    splashTimer = window.setTimeout(() => {
      splashTimer = 0;
      els.splash.hidden = true;
      els.splash.classList.remove("is-hiding");
      document.body.classList.remove("is-splashing");
    }, reducedMotion ? 0 : SPLASH_FADE_MS);
    return true;
  }

  // -------------------------------------------------------------------------
  // Переключение этапов
  // -------------------------------------------------------------------------

  function setStage(index, options) {
    const opts = options || {};
    if (!Number.isInteger(index) || index < 0 || index >= STAGES.length) return false;
    if (state.question) return false;

    const changed = index !== state.stageIndex;
    state.stageIndex = index;
    if (changed) renderBoard({ animate: true });
    if (opts.focus !== false) focusFirstAvailable(false);
    return true;
  }

  // -------------------------------------------------------------------------
  // Медиа: видео, картинки и заглушки
  // -------------------------------------------------------------------------

  function buildVideoPlaceholder(path, description) {
    const wrapper = document.createElement("div");
    wrapper.className = "media-placeholder video-placeholder";
    wrapper.innerHTML =
      '<span class="media-placeholder__icon" aria-hidden="true">' + icon("film") + "</span>" +
      '<p class="media-placeholder__title">[Место для видеоотрывка: ' + escapeHTML(fileName(path)) + "]</p>" +
      '<p class="media-placeholder__desc">' +
        escapeHTML(description || "Добавьте видеофайл в папку videos/ — и здесь появится видеовопрос.") +
      "</p>" +
      '<p class="media-placeholder__path">Файл: <code>' + escapeHTML(path) + "</code></p>";
    return wrapper;
  }

  function buildImagePlaceholder(path) {
    const wrapper = document.createElement("div");
    wrapper.className = "media-placeholder image-placeholder";
    wrapper.innerHTML =
      '<span class="media-placeholder__icon" aria-hidden="true">' + icon("image") + "</span>" +
      '<p class="media-placeholder__title">[Место для картинки: ' + escapeHTML(fileName(path)) + "]</p>" +
      '<p class="media-placeholder__desc">Файл не найден или не поддерживается. Проверьте путь в поле image в questions.js.</p>' +
      '<p class="media-placeholder__path">Путь: <code>' + escapeHTML(path) + "</code></p>";
    return wrapper;
  }

  function isCurrentSession(token) {
    return Boolean(state.question && state.question.token === token);
  }

  function buildVideoFrame(path, description, token) {
    const frame = document.createElement("div");
    frame.className = "video-frame is-loading";

    const video = document.createElement("video");
    video.className = "question-video";
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.hidden = true;
    video.setAttribute("playsinline", "");

    const placeholder = buildVideoPlaceholder(path, description);
    placeholder.hidden = true;
    frame.append(video, placeholder);

    function handleReady() {
      if (!isCurrentSession(token) || state.question.playableVideo === video) return;
      frame.classList.remove("is-loading", "is-missing");
      frame.classList.add("is-ready");
      video.hidden = false;
      placeholder.hidden = true;
      state.question.playableVideo = video;
    }

    function handleMissing() {
      if (!isCurrentSession(token)) return;
      frame.classList.remove("is-loading", "is-ready");
      frame.classList.add("is-missing");
      video.hidden = true;
      placeholder.hidden = false;
      if (state.question.playableVideo === video) state.question.playableVideo = null;
    }

    video.addEventListener("loadedmetadata", handleReady);
    video.addEventListener("loadeddata", handleReady);
    video.addEventListener("canplay", handleReady);
    video.addEventListener("error", handleMissing);

    video.src = path;
    return frame;
  }

  function buildImageFrame(path, altText, token) {
    const frame = document.createElement("div");
    frame.className = "image-frame is-loading";

    const image = document.createElement("img");
    image.className = "question-image";
    image.alt = altText;
    image.decoding = "async";
    image.hidden = true;

    const placeholder = buildImagePlaceholder(path);
    placeholder.hidden = true;
    frame.append(image, placeholder);

    image.addEventListener("load", () => {
      if (!isCurrentSession(token)) return;
      frame.classList.remove("is-loading", "is-missing");
      frame.classList.add("is-ready");
      image.hidden = false;
      placeholder.hidden = true;
    });

    image.addEventListener("error", () => {
      if (!isCurrentSession(token)) return;
      frame.classList.remove("is-loading", "is-ready");
      frame.classList.add("is-missing");
      image.hidden = true;
      placeholder.hidden = false;
    });

    image.src = path;
    return frame;
  }

  function renderMedia(question, topic, session) {
    const nodes = [];

    if (question.video) {
      nodes.push(buildVideoFrame(question.video, question.videoPlaceholder, session.token));
    }
    if (question.image) {
      nodes.push(buildImageFrame(question.image, "Иллюстрация к вопросу: " + topic.title, session.token));
    }

    const multiple = nodes.length > 1;
    els.qMedia.classList.toggle("has-multiple", multiple);
    els.qInner.classList.toggle("has-multiple-media", multiple);

    if (nodes.length === 0) return false;

    nodes.forEach((node) => els.qMedia.append(node));
    els.qMedia.hidden = false;
    els.qInner.classList.add("has-media");
    return true;
  }

  function stopVideo(video) {
    if (!video) return;
    try { video.pause(); } catch (error) { /* уже остановлено */ }
    try {
      video.removeAttribute("src");
      video.load();
    } catch (error) { /* элемент уже удалён */ }
  }

  // -------------------------------------------------------------------------
  // Полноэкранный вопрос и ответ
  // -------------------------------------------------------------------------

  /** Переключает визуальное состояние «вопрос ↔ ответ» без перерисовки экрана. */
  function syncAnswerState(showAnswer) {
    els.questionScreen.classList.toggle("is-answer", showAnswer);
    els.qQuestionPanel.setAttribute("aria-hidden", showAnswer ? "true" : "false");
    els.qAnswerPanel.setAttribute("aria-hidden", showAnswer ? "false" : "true");
    els.qQuestionPanel.toggleAttribute("inert", showAnswer);
    els.qAnswerPanel.toggleAttribute("inert", !showAnswer);
  }

  function openQuestion(stageIndex, topicIndex, questionIndex) {
    if (state.question) return false;

    const stage = STAGES[stageIndex];
    if (!stage) return false;

    const topic = stage.data.topics && stage.data.topics[topicIndex];
    const isFinal = stage.type === "final";
    // В раундах у темы массив вопросов, а в супер-финале вопрос один — его поля лежат прямо в теме.
    const question = isFinal
      ? topic
      : topic && topic.questions && topic.questions[questionIndex];

    // Текст вопроса может быть пустым — тогда вопрос обязан иметь картинку или видео
    // (например, тема «Мультфильмы»: на экране только изображение).
    if (!topic || !question) return false;
    const questionText = question.question == null ? "" : String(question.question);
    const hasQuestionText = questionText.trim().length > 0;
    const hasMedia = Boolean(question.image || question.video);
    if (!hasQuestionText && !hasMedia) return false;

    if (isFinal) {
      if (finalPlayedSet().has(topicIndex)) return false;
      // Убранную тему можно открыть обычным кликом — она возвращается в игру.
      state.removed.delete(topicIndex);
    } else if (getPlayedSet(stage.id).has(topicIndex + "-" + questionIndex)) {
      return false;
    }

    const value = isFinal ? null : stage.data.values[questionIndex];

    questionToken += 1;
    const session = {
      token: questionToken,
      stageIndex,
      topicIndex,
      questionIndex,
      isFinal,
      value,
      answerVisible: false,
      playableVideo: null
    };
    state.question = session;

    // Верхняя строка: тема и стоимость (в супер-финале стоимости нет)
    els.qTopic.textContent = topic.title;
    if (isFinal) {
      els.qValue.textContent = "";
      els.qValue.hidden = true;
    } else {
      els.qValue.textContent = String(value);
      els.qValue.hidden = false;
    }

    // Тексты вопроса и ответа
    els.qText.textContent = questionText;
    els.qAnswerText.textContent = question.answer;

    // Вопрос-картинка без текста: только изображение по центру экрана.
    // Вопрос с видео и без текста сюда не попадает — у него своя вёрстка.
    const imageOnly = Boolean(question.image) && !question.video && !hasQuestionText;
    els.qInner.classList.toggle("is-image-only", imageOnly);
    els.questionScreen.classList.toggle("is-image-only", imageOnly);

    // Сбрасываем экран в состояние «вопрос»
    syncAnswerState(false);
    els.qLive.textContent = "";

    // Медиа
    els.qMedia.innerHTML = "";
    els.qMedia.hidden = true;
    els.qMedia.classList.remove("has-multiple");
    els.qInner.classList.remove("has-media", "has-multiple-media");
    renderMedia(question, topic, session);

    els.qQuestionPanel.scrollTop = 0;
    els.qAnswerPanel.scrollTop = 0;
    els.questionScreen.setAttribute(
      "aria-label",
      "Вопрос: " + topic.title + (isFinal ? "" : ", стоимость " + value)
    );

    // Полная смена экрана: поле скрывается, вопрос занимает весь браузер
    els.boardScreen.hidden = true;
    els.questionScreen.hidden = false;
    els.questionScreen.focus({ preventScroll: true });
    return true;
  }

  function revealAnswer() {
    const session = state.question;
    if (!session || session.answerVisible) return false;

    session.answerVisible = true;

    // Видео уходит вместе с экраном вопроса — останавливаем воспроизведение.
    if (session.playableVideo) {
      try { session.playableVideo.pause(); } catch (error) { /* уже остановлено */ }
    }

    syncAnswerState(true);
    els.qAnswerPanel.scrollTop = 0;
    els.qLive.textContent = "Правильный ответ: " + els.qAnswerText.textContent;

    // Фокус остаётся на экране вопроса, чтобы Esc, M и R продолжали работать.
    els.questionScreen.focus({ preventScroll: true });
    return true;
  }

  /**
   * Закрыть экран вопроса и вернуться на игровое поле.
   * markPlayed=true — отметить вопрос сыгранным (обычное закрытие).
   * markPlayed=false — просто закрыть без отметки (используется при сбросе игры).
   */
  function closeQuestion(options) {
    const opts = options || {};
    const markPlayed = opts.markPlayed !== false;
    const restoreFocus = opts.restoreFocus !== false;
    const rerender = opts.rerender !== false;

    const session = state.question;
    if (!session) return false;

    state.question = null;

    // Останавливаем и отпускаем видео
    stopVideo(session.playableVideo);

    els.qMedia.innerHTML = "";
    els.qMedia.hidden = true;
    els.qMedia.classList.remove("has-multiple");
    els.qInner.classList.remove("has-media", "has-multiple-media", "is-image-only");
    els.questionScreen.classList.remove("is-image-only");
    els.qTopic.textContent = "";
    els.qValue.textContent = "";
    els.qValue.hidden = true;
    els.qText.textContent = "";
    els.qAnswerText.textContent = "";
    els.qLive.textContent = "";
    els.questionScreen.setAttribute("aria-label", "Экран вопроса");
    syncAnswerState(false);

    els.questionScreen.hidden = true;
    els.boardScreen.hidden = false;

    if (markPlayed) {
      if (session.isFinal) {
        finalPlayedSet().add(session.topicIndex);
        state.removed.delete(session.topicIndex);
      } else {
        getPlayedSet(STAGES[session.stageIndex].id).add(session.topicIndex + "-" + session.questionIndex);
      }
    }

    if (!rerender) return true;

    if (session.stageIndex === state.stageIndex) {
      renderBoard({ animate: false });
      if (restoreFocus) focusAfterClose(session);
    } else {
      renderBoard({ animate: false });
    }
    return true;
  }

  function toggleVideo() {
    const session = state.question;
    if (!session || session.answerVisible) return false;

    const video = session.playableVideo;
    if (!video) return false;

    if (video.paused || video.ended) {
      if (video.ended) {
        try { video.currentTime = 0; } catch (error) { /* видео ещё не готово */ }
      }
      const playing = video.play();
      if (playing && typeof playing.catch === "function") playing.catch(() => {});
    } else {
      video.pause();
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // Супер-финал: убрать / вернуть тему
  // -------------------------------------------------------------------------

  function toggleRemoved(topicIndex, options) {
    const opts = options || {};
    if (state.question) return false;

    const stage = STAGES[state.stageIndex];
    if (!stage || stage.type !== "final") return false;
    if (!Number.isInteger(topicIndex)) return false;

    const topic = stage.data.topics && stage.data.topics[topicIndex];
    if (!topic || finalPlayedSet().has(topicIndex)) return false;

    if (state.removed.has(topicIndex)) state.removed.delete(topicIndex);
    else state.removed.add(topicIndex);

    renderBoard({ animate: false });
    if (opts.focus !== false) focusFinalCard(topicIndex);
    return true;
  }

  // -------------------------------------------------------------------------
  // Сброс игры и полноэкранный режим
  // -------------------------------------------------------------------------

  function requestReset() {
    const confirmed = window.confirm(
      "Начать игру заново? Все сыгранные вопросы и убранные темы будут сброшены, а игра вернётся к Раунду 1."
    );
    if (!confirmed) return false;

    if (state.question) {
      closeQuestion({ markPlayed: false, restoreFocus: false, rerender: false });
    }

    Object.keys(state.played).forEach((key) => state.played[key].clear());
    state.removed.clear();
    state.stageIndex = 0;

    els.questionScreen.hidden = true;
    els.boardScreen.hidden = false;
    renderBoard({ animate: true });
    // Полный сброс возвращает игру к самому началу — снова показываем заставку.
    showSplash();
    return true;
  }

  function toggleFullscreen() {
    const root = document.documentElement;
    try {
      if (!document.fullscreenElement) {
        if (typeof root.requestFullscreen !== "function") return false;
        const request = root.requestFullscreen();
        if (request && typeof request.catch === "function") request.catch(() => {});
        return true;
      }
      if (typeof document.exitFullscreen === "function") {
        const exit = document.exitFullscreen();
        if (exit && typeof exit.catch === "function") exit.catch(() => {});
      }
      return true;
    } catch (error) {
      return false;
    }
  }

  // -------------------------------------------------------------------------
  // События интерфейса
  // -------------------------------------------------------------------------

  // Левая кнопка мыши: открыть вопрос (в супер-финале убранная тема возвращается в игру)
  els.board.addEventListener("click", (event) => {
    const cell = event.target.closest(".cell");
    if (cell) {
      if (cell.disabled) return;
      openQuestion(state.stageIndex, Number(cell.dataset.topic), Number(cell.dataset.question));
      return;
    }

    const card = event.target.closest(".final-card");
    if (card) {
      if (card.disabled) return;
      openQuestion(state.stageIndex, Number(card.dataset.topic), 0);
    }
  });

  // Правая кнопка мыши на карточке супер-финала: убрать / вернуть тему
  els.board.addEventListener("contextmenu", (event) => {
    const card = event.target.closest(".final-card");
    if (!card) return;

    const stage = STAGES[state.stageIndex];
    if (!stage || stage.type !== "final") return;

    event.preventDefault();
    if (card.disabled) return;
    toggleRemoved(Number(card.dataset.topic), { focus: true });
  });

  // -------------------------------------------------------------------------
  // Публичный API для keyboard.js и первичный запуск
  // -------------------------------------------------------------------------

  window.QuizApp = Object.freeze({
    isQuestionOpen: () => Boolean(state.question),
    isAnswerVisible: () => Boolean(state.question && state.question.answerVisible),
    isSplashVisible: () => state.splashVisible,
    dismissSplash,
    revealAnswer,
    closeQuestion: () => closeQuestion(),
    toggleVideo,
    setStage: (index) => setStage(index),
    requestReset,
    toggleRemoved,
    toggleFullscreen
  });

  renderBoard({ animate: true });
  // При открытии страницы всегда показываем стартовую заставку.
  if (!showSplash()) focusFirstAvailable(false);
})();
