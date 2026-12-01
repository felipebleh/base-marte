(function () {
  "use strict";

  const DATA = window.MARS_DATA || {};
  const PERIODS = Array.isArray(DATA.periods) ? DATA.periods : [];
  const HOTSPOTS = Array.isArray(DATA.hotspots) ? DATA.hotspots : [];
  const QUIZ = Array.isArray(DATA.quiz) ? DATA.quiz : [];

  const $ = (id) => document.getElementById(id);

  // DOM References
  const dom = {
    popBadge: $("popBadge"),
    btnTimeDay: $("btnTimeDay"),
    btnTimeSunset: $("btnTimeSunset"),
    btnTimeNight: $("btnTimeNight"),
    btnStorm: $("btnStorm"),
    btnXray: $("btnXray"),
    btnNarrate: $("btnNarrate"),
    btnQuiz: $("btnQuiz"),
    btnReplay: $("btnReplay"),
    btnPlay: $("btnPlay"),
    playIcon: $("playIcon"),
    playText: $("playText"),
    btnFullscreen: $("btnFullscreen"),
    fsLabel: $("fsLabel"),

    canvasWrap: $("canvasWrap"),
    simCanvas: $("simCanvas"),
    canvasPeriodBadge: $("canvasPeriodBadge"),
    canvasEnvChip: $("canvasEnvChip"),
    hotspotHint: $("hotspotHint"),
    hotspotInspector: $("hotspotInspector"),
    hotspotCategory: $("hotspotCategory"),
    btnCloseHotspot: $("btnCloseHotspot"),
    hotspotTitle: $("hotspotTitle"),
    hotspotDesc: $("hotspotDesc"),
    hotspotFormulaWrap: $("hotspotFormulaWrap"),
    hotspotFormula: $("hotspotFormula"),

    animStatus: $("animStatus"),
    metricTemp: $("metricTemp"),
    metricPressure: $("metricPressure"),
    metricPower: $("metricPower"),
    metricRadiation: $("metricRadiation"),
    barHabitability: $("barHabitability"),
    valHabitability: $("valHabitability"),
    barO2: $("barO2"),
    valO2: $("valO2"),
    barShield: $("barShield"),
    valShield: $("valShield"),
    barFood: $("barFood"),
    valFood: $("valFood"),

    heroPhotoCard: $("heroPhotoCard"),
    stepPhoto: $("stepPhoto"),
    btnZoomPhoto: $("btnZoomPhoto"),
    stepPeriodTag: $("stepPeriodTag"),
    stepTitle: $("stepTitle"),
    stepDesc: $("stepDesc"),
    stepCards: $("stepCards"),
    scienceBadge: $("scienceBadge"),
    scienceSubject: $("scienceSubject"),
    scienceExplain: $("scienceExplain"),

    stepCounter: $("stepCounter"),
    timelineProgress: $("timelineProgress"),
    timelineBar: $("timelineBar"),

    photoModal: $("photoModal"),
    photoModalCard: $("photoModalCard"),
    btnClosePhotoModal: $("btnClosePhotoModal"),
    modalImg: $("modalImg"),
    modalPeriodTag: $("modalPeriodTag"),
    modalTitle: $("modalTitle"),
    modalCaption: $("modalCaption"),

    quizModal: $("quizModal"),
    quizModalCard: $("quizModalCard"),
    btnCloseQuizModal: $("btnCloseQuizModal"),
    quizProgressText: $("quizProgressText"),
    quizScoreBadge: $("quizScoreBadge"),
    quizProgressBar: $("quizProgressBar"),
    quizQuestionView: $("quizQuestionView"),
    quizQuestionText: $("quizQuestionText"),
    quizOptions: $("quizOptions"),
    quizExplanationBox: $("quizExplanationBox"),
    quizFeedbackTitle: $("quizFeedbackTitle"),
    quizExplanationText: $("quizExplanationText"),
    btnQuizNext: $("btnQuizNext"),
    quizSummaryView: $("quizSummaryView"),
    quizTrophy: $("quizTrophy"),
    quizFinalScore: $("quizFinalScore"),
    quizFinalPct: $("quizFinalPct"),
    quizRankTitle: $("quizRankTitle"),
    quizRankDesc: $("quizRankDesc"),
    btnQuizRestart: $("btnQuizRestart"),
    btnQuizDone: $("btnQuizDone")
  };

  // Application State
  const state = {
    currentPeriodId: PERIODS.length > 0 ? PERIODS[0].id : 1,
    timeOfDay: "day",
    dustStorm: false,
    xray: false,
    narrating: false,
    isPlaying: false,
    playTimer: null,
    selectedHotspotId: null,
    animator: null,
    quiz: {
      index: 0,
      score: 0,
      answered: false
    }
  };

  const hasSpeech =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function";

  // =========================================================================
  // HELPERS
  // =========================================================================
  function clampPct(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(100, num));
  }

  function getPeriodById(id) {
    return PERIODS.find((p) => p.id === id) || PERIODS[0] || null;
  }

  function getHotspotById(id) {
    if (!id) return null;
    return HOTSPOTS.find((h) => h.id === id) || null;
  }

  function isHotspotActiveForPeriod(hotspot, periodId) {
    if (!hotspot) return false;
    const minP = hotspot.minPeriod != null ? hotspot.minPeriod : 1;
    const maxP = hotspot.maxPeriod != null ? hotspot.maxPeriod : 6;
    return periodId >= minP && periodId <= maxP;
  }

  function setText(el, text) {
    if (el) el.textContent = text != null ? String(text) : "";
  }

  function formatPopulation(robots, humans) {
    const r = robots != null ? String(robots) : "0";
    const h = humans != null ? String(humans) : "0";
    const rLabel = r === "1" ? "Robô" : "Robôs";
    const hLabel = h === "1" ? "Humano" : "Humanos";
    return `🤖 ${r} ${rLabel} • 👨‍🚀 ${h} ${hLabel}`;
  }

  function getScienceBadgeClass(badgeText) {
    const upper = String(badgeText || "").toUpperCase();
    if (upper.includes("BIOLOG")) return "science-badge--bio";
    if (upper.includes("QUÍMIC") || upper.includes("QUIMIC")) return "science-badge--chem";
    if (upper.includes("FÍSIC") || upper.includes("FISIC")) return "science-badge--phys";
    if (upper.includes("GEOGRAF") || upper.includes("GEOLOG")) return "science-badge--geo";
    return "";
  }

  // =========================================================================
  // ANIMATOR SETUP
  // =========================================================================
  function initAnimator() {
    if (!dom.simCanvas || typeof window.MarsAnimator !== "function") {
      return;
    }

    try {
      state.animator = new window.MarsAnimator(dom.simCanvas, {
        onHoverHotspot: handleHotspotHover,
        onSelectHotspot: handleHotspotSelect
      });

      if (typeof state.animator.setHotspots === "function") {
        state.animator.setHotspots(HOTSPOTS);
      }
      if (typeof state.animator.resize === "function") {
        state.animator.resize();
      }
      if (typeof state.animator.setTimeOfDay === "function") {
        state.animator.setTimeOfDay(state.timeOfDay);
      }
      if (typeof state.animator.setDustStorm === "function") {
        state.animator.setDustStorm(state.dustStorm);
      }
      if (typeof state.animator.setXray === "function") {
        state.animator.setXray(state.xray);
      }
      if (typeof state.animator.setPeriod === "function") {
        state.animator.setPeriod(state.currentPeriodId);
      }
      if (typeof state.animator.start === "function") {
        state.animator.start();
      }
    } catch (err) {
      console.error("Erro ao inicializar MarsAnimator:", err);
    }

    // Crisp HiDPI resize handling
    let resizeRaf = null;
    const scheduleResize = () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        if (state.animator && typeof state.animator.resize === "function") {
          state.animator.resize();
        }
      });
    };

    window.addEventListener("resize", scheduleResize);
    if (typeof ResizeObserver !== "undefined" && dom.canvasWrap) {
      const ro = new ResizeObserver(scheduleResize);
      ro.observe(dom.canvasWrap);
    }
  }

  // =========================================================================
  // HOTSPOT INSPECTOR
  // =========================================================================
  function handleHotspotHover(hotspot) {
    if (!dom.simCanvas) return;
    dom.simCanvas.classList.toggle("is-hovering-hotspot", Boolean(hotspot));
  }

  function handleHotspotSelect(hotspot) {
    if (!hotspot) {
      closeHotspotInspector(false);
      return;
    }

    const id = typeof hotspot === "string" ? hotspot : hotspot.id;
    const resolved = getHotspotById(id) || (typeof hotspot === "object" ? hotspot : null);
    if (!resolved) {
      closeHotspotInspector(true);
      return;
    }

    state.selectedHotspotId = resolved.id || null;
    if (state.animator && typeof state.animator.setSelectedHotspot === "function") {
      state.animator.setSelectedHotspot(state.selectedHotspotId);
    }

    setText(dom.hotspotCategory, resolved.category || "ESTRUTURA");
    setText(dom.hotspotTitle, resolved.title || resolved.label || "Ponto de Interesse");
    setText(dom.hotspotDesc, resolved.description || "");

    if (resolved.formula && String(resolved.formula).trim()) {
      setText(dom.hotspotFormula, resolved.formula);
      if (dom.hotspotFormulaWrap) dom.hotspotFormulaWrap.classList.remove("is-hidden");
    } else if (dom.hotspotFormulaWrap) {
      dom.hotspotFormulaWrap.classList.add("is-hidden");
    }

    if (dom.hotspotInspector) {
      dom.hotspotInspector.classList.remove("is-hidden");
    }
    if (dom.hotspotHint) {
      dom.hotspotHint.classList.add("is-hidden");
    }
  }

  function closeHotspotInspector(syncAnimator) {
    state.selectedHotspotId = null;
    if (dom.hotspotInspector) {
      dom.hotspotInspector.classList.add("is-hidden");
    }
    if (dom.hotspotHint) {
      dom.hotspotHint.classList.remove("is-hidden");
    }
    if (syncAnimator !== false && state.animator && typeof state.animator.setSelectedHotspot === "function") {
      state.animator.setSelectedHotspot(null);
    }
  }

  // =========================================================================
  // ENVIRONMENT CONTROLS (TIME OF DAY, DUST STORM, X-RAY)
  // =========================================================================
  function updateEnvHudChip() {
    if (!dom.canvasEnvChip) return;

    const timeLabels = {
      day: "☀️ Dia Marciano",
      sunset: "🌅 Pôr do Sol Azul",
      night: "🌙 Noite Marciana"
    };

    const parts = [timeLabels[state.timeOfDay] || timeLabels.day];
    if (state.dustStorm) {
      parts.push("🌪️ Tempestade Ativa");
    } else {
      parts.push("Céu Limpo");
    }
    if (state.xray) {
      parts.push("🔍 Scanner Raio-X");
    }

    dom.canvasEnvChip.textContent = parts.join(" • ");
    dom.canvasEnvChip.classList.toggle("is-storm", state.dustStorm);
    dom.canvasEnvChip.classList.toggle("is-xray", state.xray && !state.dustStorm);
  }

  function setTimeOfDay(mode) {
    const valid = mode === "day" || mode === "sunset" || mode === "night" ? mode : "day";
    state.timeOfDay = valid;

    [dom.btnTimeDay, dom.btnTimeSunset, dom.btnTimeNight].forEach((btn) => {
      if (!btn) return;
      const isMatch = btn.getAttribute("data-time") === valid;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-pressed", String(isMatch));
    });

    if (state.animator && typeof state.animator.setTimeOfDay === "function") {
      state.animator.setTimeOfDay(valid);
    }
    updateEnvHudChip();
  }

  function cycleTimeOfDay() {
    const order = ["day", "sunset", "night"];
    const nextIdx = (order.indexOf(state.timeOfDay) + 1) % order.length;
    setTimeOfDay(order[nextIdx]);
  }

  function setDustStorm(enabled) {
    state.dustStorm = Boolean(enabled);
    if (dom.btnStorm) {
      dom.btnStorm.classList.toggle("is-active", state.dustStorm);
      dom.btnStorm.setAttribute("aria-pressed", String(state.dustStorm));
    }
    if (state.animator && typeof state.animator.setDustStorm === "function") {
      state.animator.setDustStorm(state.dustStorm);
    }
    updateEnvHudChip();
  }

  function setXray(enabled) {
    state.xray = Boolean(enabled);
    if (dom.btnXray) {
      dom.btnXray.classList.toggle("is-active", state.xray);
      dom.btnXray.setAttribute("aria-pressed", String(state.xray));
    }
    if (state.animator && typeof state.animator.setXray === "function") {
      state.animator.setXray(state.xray);
    }
    updateEnvHudChip();
  }

  // =========================================================================
  // VOICE NARRATION (WEB SPEECH API - pt-BR)
  // =========================================================================
  function stopNarrationSpeech() {
    if (!hasSpeech) return;
    try {
      window.speechSynthesis.cancel();
    } catch (_) {
      // Safe no-op
    }
  }

  function speakPeriod(period) {
    if (!hasSpeech || !state.narrating || !period) return;
    stopNarrationSpeech();

    const text = period.narration || `${period.title || ""}. ${period.desc || ""}`.trim();
    if (!text) return;

    try {
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = "pt-BR";
      utterance.rate = 1.02;
      utterance.pitch = 1.0;

      const voices = window.speechSynthesis.getVoices() || [];
      const ptVoice =
        voices.find((v) => /pt[-_]BR/i.test(v.lang)) ||
        voices.find((v) => /^pt/i.test(v.lang));
      if (ptVoice) {
        utterance.voice = ptVoice;
      }

      window.speechSynthesis.speak(utterance);
    } catch (_) {
      // Guard against browser speech errors
    }
  }

  function toggleNarration() {
    if (!hasSpeech) return;
    state.narrating = !state.narrating;

    if (dom.btnNarrate) {
      dom.btnNarrate.classList.toggle("is-active", state.narrating);
      dom.btnNarrate.setAttribute("aria-pressed", String(state.narrating));
    }

    if (state.narrating) {
      speakPeriod(getPeriodById(state.currentPeriodId));
    } else {
      stopNarrationSpeech();
    }
  }

  // =========================================================================
  // TIMELINE & PERIOD RENDERING
  // =========================================================================
  function buildTimelineButtons() {
    if (!dom.timelineBar) return;
    dom.timelineBar.innerHTML = "";

    PERIODS.forEach((period, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step-btn";
      btn.setAttribute("data-period-id", String(period.id));
      btn.setAttribute("title", `${period.timeLabel} — ${period.title}`);

      const marker = document.createElement("span");
      marker.className = "step-btn__marker";
      marker.textContent = String(index + 1);

      const textWrap = document.createElement("span");
      textWrap.className = "step-btn__text";

      const timeEl = document.createElement("span");
      timeEl.className = "step-btn__time";
      timeEl.textContent = period.timeLabel || `Fase ${index + 1}`;

      const nameEl = document.createElement("span");
      nameEl.className = "step-btn__name";
      nameEl.textContent = period.shortName || period.title || "";

      textWrap.appendChild(timeEl);
      textWrap.appendChild(nameEl);
      btn.appendChild(marker);
      btn.appendChild(textWrap);

      btn.addEventListener("click", () => {
        if (state.isPlaying) {
          stopAutoPlay();
        }
        selectPeriod(period.id);
      });

      dom.timelineBar.appendChild(btn);
    });
  }

  function renderComparisonBoxes(period) {
    if (!dom.stepCards) return;
    dom.stepCards.innerHTML = "";

    const specs = [
      { data: period.leftBox, variant: "compare-box--left" },
      { data: period.rightBox, variant: "compare-box--right" }
    ];

    specs.forEach(({ data, variant }) => {
      if (!data) return;
      const box = document.createElement("div");
      box.className = `compare-box ${variant}`;

      const title = document.createElement("h3");
      title.className = "compare-box__title";
      title.textContent = data.title || "";
      box.appendChild(title);

      const list = document.createElement("ul");
      list.className = "compare-list";
      const items = Array.isArray(data.items) ? data.items : [];
      items.forEach((item) => {
        const li = document.createElement("li");
        li.textContent = String(item);
        list.appendChild(li);
      });

      box.appendChild(list);
      dom.stepCards.appendChild(box);
    });
  }

  function updateTelemetry(metrics) {
    const m = metrics || {};

    setText(dom.popBadge, formatPopulation(m.robots, m.humans));
    setText(dom.metricTemp, m.temp || "--");
    setText(dom.metricPressure, m.pressure || "--");
    setText(dom.metricPower, m.power || "--");
    setText(dom.metricRadiation, m.radiation || "--");

    const habPct = clampPct(m.habitabilityPct);
    const o2Pct = clampPct(m.o2Pct);
    const shieldPct = clampPct(m.shieldPct);
    const foodPct = clampPct(m.foodPct);

    if (dom.barHabitability) dom.barHabitability.style.width = `${habPct}%`;
    setText(dom.valHabitability, `${habPct}%`);

    if (dom.barO2) dom.barO2.style.width = `${o2Pct}%`;
    setText(dom.valO2, m.o2 || `${o2Pct}%`);

    if (dom.barShield) dom.barShield.style.width = `${shieldPct}%`;
    setText(dom.valShield, `${shieldPct}%`);

    if (dom.barFood) dom.barFood.style.width = `${foodPct}%`;
    setText(dom.valFood, m.food || `${foodPct}%`);
  }

  function updateTimelineUI(currentIndex) {
    const total = Math.max(1, PERIODS.length);
    const pct = ((currentIndex + 1) / total) * 100;

    setText(dom.stepCounter, `Etapa ${currentIndex + 1} de ${total}`);
    if (dom.timelineProgress) {
      dom.timelineProgress.style.width = `${pct}%`;
    }

    if (!dom.timelineBar) return;
    const buttons = dom.timelineBar.querySelectorAll(".step-btn");
    buttons.forEach((btn, idx) => {
      const isActive = idx === currentIndex;
      const isCompleted = idx < currentIndex;
      btn.classList.toggle("is-active", isActive);
      btn.classList.toggle("is-completed", isCompleted);
      btn.setAttribute("aria-current", isActive ? "step" : "false");

      const marker = btn.querySelector(".step-btn__marker");
      if (marker) {
        marker.textContent = isCompleted ? "✓" : String(idx + 1);
      }
    });
  }

  function selectPeriod(periodId) {
    const period = getPeriodById(periodId);
    if (!period) return;

    state.currentPeriodId = period.id;
    const currentIndex = Math.max(0, PERIODS.findIndex((p) => p.id === period.id));

    // Close hotspot inspector if the selected hotspot doesn't exist in this period
    if (state.selectedHotspotId) {
      const currentHotspot = getHotspotById(state.selectedHotspotId);
      if (!isHotspotActiveForPeriod(currentHotspot, period.id)) {
        closeHotspotInspector(true);
      }
    }

    // Update Canvas Animator
    if (state.animator && typeof state.animator.setPeriod === "function") {
      state.animator.setPeriod(period.id);
    }

    // Update Left Stage HUD & Telemetry
    setText(dom.canvasPeriodBadge, (period.timeLabel || `FASE ${period.id}`).toUpperCase());
    setText(dom.animStatus, period.animStatus || "⚡ Simulação em tempo real");
    updateTelemetry(period.metrics);

    // Update Right Pane Hero Photo & Content
    if (dom.stepPhoto && period.image) {
      if (dom.stepPhoto.getAttribute("src") !== period.image) {
        dom.stepPhoto.style.opacity = "0.25";
        dom.stepPhoto.src = period.image;
        dom.stepPhoto.alt = period.title || "Ilustração conceitual de Marte";
        requestAnimationFrame(() => {
          dom.stepPhoto.style.opacity = "1";
        });
      }
    }
    setText(dom.stepPeriodTag, period.periodTag || "");
    setText(dom.stepTitle, period.title || "");
    setText(dom.stepDesc, period.desc || "");
    renderComparisonBoxes(period);

    // Science connection card
    const sci = period.science || {};
    if (dom.scienceBadge) {
      dom.scienceBadge.textContent = sci.badge || "CIÊNCIAS";
      dom.scienceBadge.className = "science-badge";
      const extraClass = getScienceBadgeClass(sci.badge);
      if (extraClass) dom.scienceBadge.classList.add(extraClass);
    }
    setText(dom.scienceSubject, sci.subject || "");
    setText(dom.scienceExplain, sci.text || "");

    // Timeline dock
    updateTimelineUI(currentIndex);

    // Auto-narrate if narration mode is ON
    if (state.narrating) {
      speakPeriod(period);
    }
  }

  function stepPeriod(delta) {
    if (PERIODS.length === 0) return;
    const idx = PERIODS.findIndex((p) => p.id === state.currentPeriodId);
    const nextIdx = Math.max(0, Math.min(PERIODS.length - 1, idx + delta));
    if (nextIdx !== idx) {
      selectPeriod(PERIODS[nextIdx].id);
    }
  }

  // =========================================================================
  // AUTO-PLAY & REPLAY BUILD
  // =========================================================================
  function startAutoPlay() {
    if (PERIODS.length < 2) return;
    state.isPlaying = true;
    updatePlayButton();

    // If at the last period when pressing play, restart cleanly from Period 1
    const lastPeriod = PERIODS[PERIODS.length - 1];
    if (lastPeriod && state.currentPeriodId === lastPeriod.id) {
      selectPeriod(PERIODS[0].id);
    }

    clearInterval(state.playTimer);
    state.playTimer = setInterval(() => {
      const idx = PERIODS.findIndex((p) => p.id === state.currentPeriodId);
      const nextIdx = (idx + 1) % PERIODS.length;
      selectPeriod(PERIODS[nextIdx].id);
    }, 7500);
  }

  function stopAutoPlay() {
    state.isPlaying = false;
    clearInterval(state.playTimer);
    state.playTimer = null;
    updatePlayButton();
  }

  function toggleAutoPlay() {
    if (state.isPlaying) {
      stopAutoPlay();
    } else {
      startAutoPlay();
    }
  }

  function updatePlayButton() {
    if (dom.btnPlay) {
      dom.btnPlay.classList.toggle("is-active", state.isPlaying);
      dom.btnPlay.setAttribute("aria-pressed", String(state.isPlaying));
    }
    setText(dom.playIcon, state.isPlaying ? "⏸" : "▶");
    setText(dom.playText, state.isPlaying ? "Pausar" : "Evoluir");
  }

  function replayCurrentBuild() {
    if (state.animator && typeof state.animator.replayBuild === "function") {
      state.animator.replayBuild();
    }
  }

  // =========================================================================
  // FULLSCREEN
  // =========================================================================
  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFullscreenLabel() {
    setText(dom.fsLabel, isFullscreen() ? "Sair" : "Tela Cheia");
    setTimeout(() => {
      if (state.animator && typeof state.animator.resize === "function") {
        state.animator.resize();
      }
    }, 120);
  }

  function toggleFullScreen() {
    try {
      if (!isFullscreen()) {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    } catch (_) {
      // Ignore fullscreen restrictions
    }
  }

  // =========================================================================
  // MODAL 1: PHOTO LIGHTBOX
  // =========================================================================
  function isPhotoModalOpen() {
    return Boolean(dom.photoModal && !dom.photoModal.classList.contains("is-hidden"));
  }

  function openPhotoModal() {
    const period = getPeriodById(state.currentPeriodId);
    if (!period || !dom.photoModal) return;

    if (dom.modalImg) {
      dom.modalImg.src = period.image || "";
      dom.modalImg.alt = period.title || "Ilustração ampliada de Marte";
    }
    setText(dom.modalPeriodTag, period.periodTag || period.timeLabel || "");
    setText(dom.modalTitle, period.title || "");
    setText(dom.modalCaption, period.imageCaption || period.desc || "");

    dom.photoModal.classList.remove("is-hidden");
  }

  function closePhotoModal() {
    if (dom.photoModal) {
      dom.photoModal.classList.add("is-hidden");
    }
  }

  // =========================================================================
  // MODAL 2: INTERACTIVE CLASSROOM QUIZ
  // =========================================================================
  function isQuizModalOpen() {
    return Boolean(dom.quizModal && !dom.quizModal.classList.contains("is-hidden"));
  }

  function openQuizModal() {
    if (!dom.quizModal || QUIZ.length === 0) return;
    if (state.isPlaying) stopAutoPlay();

    state.quiz.index = 0;
    state.quiz.score = 0;
    state.quiz.answered = false;

    if (dom.quizQuestionView) dom.quizQuestionView.classList.remove("is-hidden");
    if (dom.quizSummaryView) dom.quizSummaryView.classList.add("is-hidden");

    renderQuizQuestion();
    dom.quizModal.classList.remove("is-hidden");
  }

  function closeQuizModal() {
    if (dom.quizModal) {
      dom.quizModal.classList.add("is-hidden");
    }
  }

  function renderQuizQuestion() {
    const total = QUIZ.length;
    const q = QUIZ[state.quiz.index];
    if (!q) {
      renderQuizSummary();
      return;
    }

    state.quiz.answered = false;

    setText(dom.quizProgressText, `Pergunta ${state.quiz.index + 1} de ${total}`);
    setText(dom.quizScoreBadge, `Acertos: ${state.quiz.score}`);
    if (dom.quizProgressBar) {
      dom.quizProgressBar.style.width = `${((state.quiz.index + 1) / total) * 100}%`;
    }

    setText(dom.quizQuestionText, q.question || "");

    if (dom.quizExplanationBox) {
      dom.quizExplanationBox.classList.add("is-hidden");
      dom.quizExplanationBox.classList.remove("is-correct", "is-wrong");
    }
    if (dom.btnQuizNext) {
      dom.btnQuizNext.classList.add("is-hidden");
    }

    if (!dom.quizOptions) return;
    dom.quizOptions.innerHTML = "";

    const letters = ["A", "B", "C", "D", "E"];
    const options = Array.isArray(q.options) ? q.options : [];

    options.forEach((optText, optIndex) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-option";

      const letterSpan = document.createElement("span");
      letterSpan.className = "quiz-option__letter";
      letterSpan.textContent = letters[optIndex] || String(optIndex + 1);

      const textSpan = document.createElement("span");
      textSpan.className = "quiz-option__text";
      textSpan.textContent = String(optText);

      const statusSpan = document.createElement("span");
      statusSpan.className = "quiz-option__status";

      btn.appendChild(letterSpan);
      btn.appendChild(textSpan);
      btn.appendChild(statusSpan);

      btn.addEventListener("click", () => handleQuizAnswer(optIndex));
      dom.quizOptions.appendChild(btn);
    });
  }

  function handleQuizAnswer(selectedIndex) {
    if (state.quiz.answered) return;
    const q = QUIZ[state.quiz.index];
    if (!q) return;

    state.quiz.answered = true;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) {
      state.quiz.score += 1;
      setText(dom.quizScoreBadge, `Acertos: ${state.quiz.score}`);
    }

    if (dom.quizOptions) {
      const buttons = dom.quizOptions.querySelectorAll(".quiz-option");
      buttons.forEach((btn, idx) => {
        btn.disabled = true;
        const statusEl = btn.querySelector(".quiz-option__status");

        if (idx === q.correctIndex) {
          btn.classList.add("is-correct");
          if (statusEl) statusEl.textContent = "✓";
        } else if (idx === selectedIndex) {
          btn.classList.add("is-wrong");
          if (statusEl) statusEl.textContent = "✕";
        } else {
          btn.classList.add("is-dimmed");
        }
      });
    }

    if (dom.quizExplanationBox) {
      dom.quizExplanationBox.classList.remove("is-hidden", "is-correct", "is-wrong");
      dom.quizExplanationBox.classList.add(isCorrect ? "is-correct" : "is-wrong");
      setText(
        dom.quizFeedbackTitle,
        isCorrect ? "✅ Resposta Correta! Muito bem, turma!" : "❌ Quase lá! Veja a explicação científica:"
      );
      setText(dom.quizExplanationText, q.explanation || "");
    }

    if (dom.btnQuizNext) {
      const isLast = state.quiz.index >= QUIZ.length - 1;
      dom.btnQuizNext.textContent = isLast ? "Ver Resultado Final 🏆" : "Próxima Pergunta →";
      dom.btnQuizNext.classList.remove("is-hidden");
    }
  }

  function renderQuizSummary() {
    const total = Math.max(1, QUIZ.length);
    const pct = Math.round((state.quiz.score / total) * 100);

    if (dom.quizQuestionView) dom.quizQuestionView.classList.add("is-hidden");
    if (dom.quizSummaryView) dom.quizSummaryView.classList.remove("is-hidden");
    if (dom.quizProgressBar) dom.quizProgressBar.style.width = "100%";

    setText(dom.quizFinalScore, `${state.quiz.score} / ${total}`);
    setText(dom.quizFinalPct, `${pct}% de aproveitamento`);

    let trophy = "🌌";
    let rank = "Cadete em Treinamento!";
    let desc =
      "Ótimo começo! Revisem os pontos pulsantes na simulação de Marte e tentem o desafio novamente.";

    if (pct === 100) {
      trophy = "🏆";
      rank = "Comandante da Missão Ares-Prime!";
      desc =
        "Desempenho impecável! A turma dominou Química, Física, Biologia e Geologia aplicadas à colonização marciana.";
    } else if (pct >= 75) {
      trophy = "🚀";
      rank = "Engenheiros Aeroespaciais de Elite!";
      desc =
        "Excelente trabalho! A equipe já está pronta para projetar habitats pressurizados e sistemas de suporte à vida.";
    } else if (pct >= 50) {
      trophy = "🛰️";
      rank = "Exploradores Marcianos!";
      desc =
        "Bom resultado! Explorar o modo Raio-X e os cartões de Ensino Médio vai ajudar a fechar 100% na próxima.";
    }

    setText(dom.quizTrophy, trophy);
    setText(dom.quizRankTitle, rank);
    setText(dom.quizRankDesc, desc);
  }

  // =========================================================================
  // EVENT BINDINGS & KEYBOARD SHORTCUTS
  // =========================================================================
  function bindEvents() {
    // Time of Day buttons
    [dom.btnTimeDay, dom.btnTimeSunset, dom.btnTimeNight].forEach((btn) => {
      if (!btn) return;
      btn.addEventListener("click", () => {
        setTimeOfDay(btn.getAttribute("data-time"));
      });
    });

    // Environment & Action controls
    if (dom.btnStorm) {
      dom.btnStorm.addEventListener("click", () => setDustStorm(!state.dustStorm));
    }
    if (dom.btnXray) {
      dom.btnXray.addEventListener("click", () => setXray(!state.xray));
    }
    if (dom.btnNarrate) {
      if (!hasSpeech) {
        dom.btnNarrate.disabled = true;
        dom.btnNarrate.title = "Narração por voz indisponível neste navegador";
      } else {
        dom.btnNarrate.addEventListener("click", toggleNarration);
      }
    }
    if (dom.btnQuiz) {
      if (QUIZ.length === 0) {
        dom.btnQuiz.disabled = true;
      } else {
        dom.btnQuiz.addEventListener("click", openQuizModal);
      }
    }
    if (dom.btnReplay) {
      dom.btnReplay.addEventListener("click", replayCurrentBuild);
    }
    if (dom.btnPlay) {
      dom.btnPlay.addEventListener("click", toggleAutoPlay);
    }
    if (dom.btnFullscreen) {
      dom.btnFullscreen.addEventListener("click", toggleFullScreen);
    }

    // Hotspot Inspector Close
    if (dom.btnCloseHotspot) {
      dom.btnCloseHotspot.addEventListener("click", () => closeHotspotInspector(true));
    }

    // Hero Photo Lightbox
    if (dom.heroPhotoCard) {
      dom.heroPhotoCard.addEventListener("click", openPhotoModal);
      dom.heroPhotoCard.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPhotoModal();
        }
      });
    }
    if (dom.btnZoomPhoto) {
      dom.btnZoomPhoto.addEventListener("click", (e) => {
        e.stopPropagation();
        openPhotoModal();
      });
    }
    if (dom.btnClosePhotoModal) {
      dom.btnClosePhotoModal.addEventListener("click", closePhotoModal);
    }
    if (dom.photoModal) {
      dom.photoModal.addEventListener("click", closePhotoModal);
    }
    if (dom.photoModalCard) {
      dom.photoModalCard.addEventListener("click", (e) => e.stopPropagation());
    }

    // Quiz Modal
    if (dom.btnCloseQuizModal) {
      dom.btnCloseQuizModal.addEventListener("click", closeQuizModal);
    }
    if (dom.quizModal) {
      dom.quizModal.addEventListener("click", closeQuizModal);
    }
    if (dom.quizModalCard) {
      dom.quizModalCard.addEventListener("click", (e) => e.stopPropagation());
    }
    if (dom.btnQuizNext) {
      dom.btnQuizNext.addEventListener("click", () => {
        if (state.quiz.index < QUIZ.length - 1) {
          state.quiz.index += 1;
          renderQuizQuestion();
        } else {
          renderQuizSummary();
        }
      });
    }
    if (dom.btnQuizRestart) {
      dom.btnQuizRestart.addEventListener("click", openQuizModal);
    }
    if (dom.btnQuizDone) {
      dom.btnQuizDone.addEventListener("click", closeQuizModal);
    }

    // Fullscreen change listener
    document.addEventListener("fullscreenchange", updateFullscreenLabel);
    document.addEventListener("webkitfullscreenchange", updateFullscreenLabel);

    // Cleanup narration on unload
    window.addEventListener("beforeunload", stopNarrationSpeech);

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const target = e.target;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isEditable) return;

      const key = e.key;

      // Escape closes active modal or hotspot inspector
      if (key === "Escape") {
        if (isQuizModalOpen()) {
          closeQuizModal();
          return;
        }
        if (isPhotoModalOpen()) {
          closePhotoModal();
          return;
        }
        if (state.selectedHotspotId) {
          closeHotspotInspector(true);
        }
        return;
      }

      // If any modal is open, ignore stage navigation shortcuts
      if (isQuizModalOpen() || isPhotoModalOpen()) {
        return;
      }

      if (key === "ArrowRight" || key === "PageDown") {
        e.preventDefault();
        if (state.isPlaying) stopAutoPlay();
        stepPeriod(1);
      } else if (key === "ArrowLeft" || key === "PageUp") {
        e.preventDefault();
        if (state.isPlaying) stopAutoPlay();
        stepPeriod(-1);
      } else if (key === " ") {
        e.preventDefault();
        toggleAutoPlay();
      } else if (key === "f" || key === "F") {
        e.preventDefault();
        toggleFullScreen();
      } else if (key === "x" || key === "X") {
        e.preventDefault();
        setXray(!state.xray);
      } else if (key === "t" || key === "T") {
        e.preventDefault();
        setDustStorm(!state.dustStorm);
      } else if (key === "d" || key === "D") {
        e.preventDefault();
        cycleTimeOfDay();
      } else if (key === "r" || key === "R") {
        e.preventDefault();
        replayCurrentBuild();
      } else if (key === "n" || key === "N") {
        if (hasSpeech) {
          e.preventDefault();
          toggleNarration();
        }
      } else if (key === "q" || key === "Q") {
        if (QUIZ.length > 0) {
          e.preventDefault();
          openQuizModal();
        }
      } else if (/^[1-6]$/.test(key)) {
        const targetId = Number(key);
        const found = PERIODS.find((p) => p.id === targetId);
        if (found) {
          if (state.isPlaying) stopAutoPlay();
          selectPeriod(found.id);
        }
      }
    });
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  function init() {
    buildTimelineButtons();
    bindEvents();
    updateEnvHudChip();
    initAnimator();

    if (PERIODS.length > 0) {
      selectPeriod(PERIODS[0].id);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
