/* ==================== Mini Utils ==================== */
const $ = (s) => document.querySelector(s);
const time = () => new Date().toLocaleTimeString();
function log(type, msg) {
  const line = document.createElement("div");
  line.className = "log";
  line.textContent = `${type}: ${msg} • ${time()}`;
  $("#logs")?.prepend(line);
}

/* ===== User Profile / Language Prefs ===== */
const profileKey = "jarvis.profile.v1";
const defaultProfile = {
  name: "Commander",
  asrLang: "en-IN",
  ttsLang: "en-IN",
};
let userProfile = { ...defaultProfile };

function loadProfile() {
  try {
    const s = localStorage.getItem(profileKey);
    if (s) userProfile = { ...defaultProfile, ...JSON.parse(s) };
  } catch {}
  $("#displayName") && ($("#displayName").textContent = userProfile.name);
  const sel = $("#langSelect");
  if (sel) sel.value = userProfile.asrLang;
}
function saveProfile() {
  try {
    localStorage.setItem(profileKey, JSON.stringify(userProfile));
  } catch {}
  $("#displayName") && ($("#displayName").textContent = userProfile.name);
}
loadProfile();

/* ==================== Universe Starfield (unchanged visuals) ==================== */
(function starfield() {
  const layers = [
    {
      id: "#layerBack",
      count: 140,
      speed: 0.08,
      color: "rgba(155,255,255,.35)",
      size: [0.5, 1.2],
    },
    {
      id: "#layerMid",
      count: 90,
      speed: 0.18,
      color: "rgba(120,255,255,.55)",
      size: [1, 2],
    },
    {
      id: "#layerFront",
      count: 60,
      speed: 0.35,
      color: "rgba( 80,255,255,.75)",
      size: [1.5, 2.8],
      shooting: true,
    },
  ];
  let w = innerWidth,
    h = innerHeight;
  addEventListener("resize", () => {
    w = innerWidth;
    h = innerHeight;
    layers.forEach((l) => {
      const c = $(l.id);
      if (c) {
        c.width = w;
        c.height = h;
      }
    });
  });
  layers.forEach((L) => {
    const c = $(L.id);
    if (!c) return;
    const ctx = c.getContext("2d");
    c.width = w;
    c.height = h;
    const stars = new Array(L.count).fill(0).map(() => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: L.size[0] + Math.random() * (L.size[1] - L.size[0]),
      vx: (Math.random() - 0.5) * L.speed,
      vy: (Math.random() - 0.5) * L.speed,
    }));
    let shooting = L.shooting
      ? {
          x: Math.random() * w,
          y: -20,
          vx: Math.random() * 0.8 + 0.6,
          vy: Math.random() * 0.6 + 0.4,
          life: 0,
        }
      : null;
    (function tick() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = L.color;
      stars.forEach((s) => {
        s.x += s.vx;
        s.y += s.vy;
        if (s.x < 0) s.x = w;
        if (s.x > w) s.x = 0;
        if (s.y < 0) s.y = h;
        if (s.y > h) s.y = 0;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });
      if (shooting) {
        shooting.life += 1;
        ctx.strokeStyle = "rgba(255,255,255,.7)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(shooting.x, shooting.y);
        ctx.lineTo(
          shooting.x - shooting.vx * 30,
          shooting.y - shooting.vy * 30
        );
        ctx.stroke();
        shooting.x += shooting.vx * 4;
        shooting.y += shooting.vy * 4;
        if (shooting.x > w + 60 || shooting.y > h + 60 || shooting.life > 240) {
          if (Math.random() < 0.008)
            shooting = {
              x: Math.random() * w,
              y: -20,
              vx: Math.random() * 0.8 + 0.6,
              vy: Math.random() * 0.6 + 0.4,
              life: 0,
            };
        }
      }
      requestAnimationFrame(tick);
    })();
  });
})();

/* ==================== Audio + TTS Unlock & Voice Init ==================== */
let audioCtx = null;
let JARVIS_VOICE = null;
let TTS_READY = false;

function ensureAudioContext() {
  try {
    if (!audioCtx)
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") {
      return audioCtx.resume().then(() => log("AUDIO", "AudioContext resumed"));
    }
    return Promise.resolve();
  } catch (e) {
    log("AUDIO", "AudioContext not available");
    return Promise.resolve();
  }
}

function chooseVoice(list, langPref) {
  const prefs = [
    langPref,
    userProfile.ttsLang,
    "en-IN",
    "en-GB",
    "en-US",
  ].filter(Boolean);
  const prefNames = [/Daniel|Guy|Brian|George|Arthur|Ryan|Male/i];
  let best = null,
    score = -1;
  for (const v of list) {
    let s = 0;
    if (
      prefs.some((lng) =>
        v.lang?.toLowerCase().startsWith(String(lng).toLowerCase())
      )
    )
      s += 6;
    if (prefNames.some((rx) => rx.test(v.name))) s += 2;
    if (/en/i.test(v.lang)) s += 1;
    if (s > score) {
      score = s;
      best = v;
    }
  }
  return best || list[0] || null;
}

async function setVoiceFor(lang) {
  if (!("speechSynthesis" in window)) {
    TTS_READY = false;
    return false;
  }
  let list = speechSynthesis.getVoices();
  if (!list || !list.length) {
    await new Promise((res) => {
      const t = setTimeout(res, 1200);
      speechSynthesis.onvoiceschanged = () => {
        clearTimeout(t);
        res();
      };
    });
    list = speechSynthesis.getVoices();
  }
  if (!list || !list.length) {
    TTS_READY = false;
    return false;
  }
  // if target language has no voice, we’ll fall back to English voice
  const match = list.find((v) =>
    v.lang?.toLowerCase().startsWith(lang.toLowerCase())
  );
  JARVIS_VOICE = chooseVoice(list, match?.lang || "en-IN");
  TTS_READY = true;
  log(
    "VOICE",
    `Voice selected → ${JARVIS_VOICE?.name || "default"} (${
      JARVIS_VOICE?.lang
    })`
  );
  return true;
}

let rec = null,
  listening = false,
  userRequestedMic = false,
  autoRestart = true;
let MIC_WAS_LISTENING = false;

function speak(text, { rate = 1, pitch = 1, volume = 1 } = {}) {
  if (!("speechSynthesis" in window)) {
    log("TTS", "speechSynthesis not available");
    return;
  }
  if (!TTS_READY) {
    log("TTS", "TTS not ready");
    return;
  }

  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  u.pitch = pitch;
  u.volume = volume;
  if (JARVIS_VOICE) {
    u.voice = JARVIS_VOICE;
    u.lang = JARVIS_VOICE.lang;
  } else {
    u.lang = userProfile.ttsLang || "en-IN";
  }

  if (listening) {
    MIC_WAS_LISTENING = true;
    try {
      rec.abort();
    } catch {}
  }

  try {
    speechSynthesis.resume();
  } catch {}
  try {
    speechSynthesis.cancel();
  } catch {}
  speechSynthesis.speak(u);

  u.onstart = () =>
    log(
      "TTS",
      `Speaking: "${text.slice(0, 48)}${text.length > 48 ? "…" : ""}"`
    );
  u.onend = () => {
    if (MIC_WAS_LISTENING) {
      MIC_WAS_LISTENING = false;
      setTimeout(() => startListening(true), 120);
    }
  };

  // Chrome “paused” quirk nudge
  const nudger = setInterval(() => {
    if (!speechSynthesis.speaking) clearInterval(nudger);
    else
      try {
        speechSynthesis.resume();
      } catch {}
  }, 250);
}

/* ==================== Boot Overlay & Initialization ==================== */
const boot = $("#boot");
const bootBtn = $("#bootBtn");
let booted = false;

function beep(freq = 660, ms = 140, vol = 0.0009) {
  try {
    const ctx =
      audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    g.gain.value = vol;
    o.type = "sine";
    o.frequency.value = freq;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    setTimeout(() => o.stop(), ms);
  } catch {}
}

async function dismissBoot() {
  if (booted) return;
  booted = true;

  await ensureAudioContext();

  // ask mic permission early (and release tracks)
  try {
    if (navigator.mediaDevices?.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      log("VOICE", "Microphone permission granted.");
    } else {
      log("VOICE", "mediaDevices.getUserMedia not available");
    }
  } catch {
    log("VOICE", "Microphone permission denied or blocked.");
  }

  await setVoiceFor(userProfile.ttsLang); // prepare voice for selected language
  beep(660, 200, 0.0007);

  if (boot) {
    boot.style.transition =
      "opacity .32s ease, transform .32s cubic-bezier(.22,.61,.36,1)";
    boot.style.opacity = "0";
    boot.style.transform = "scale(.985)";
    boot.style.pointerEvents = "none";
    setTimeout(() => boot.remove(), 360);
  }
  log("SYSTEM", "Boot complete — systems green");

  // Greet reliably with fallback if device lacks that language voice
  const greetMap = {
    en: `Jarvis three sixty online. Welcome, ${userProfile.name}. Systems nominal. You can say, Select INFY, or Buy INFY 500, or say Help.`,
    hi: `जार्विस थ्री सिक्स्टी ऑनलाइन। स्वागत है, ${userProfile.name}। सिस्टम सामान्य है। आप बोल सकते हैं: इंफी खोलो, या इंफी के 500 शेयर खरीदो, या हेल्प बोलें।`,
    ta: `ஜார்விஸ் 360 இயக்கத்தில். வரவேற்கிறேன், ${userProfile.name}. "INFY திற" அல்லது "INFY 500 வாங்கு" என்று சொல்லலாம்.`,
    te: `జార్విస్ 360 ఆన్‌లైన్. స్వాగతం, ${userProfile.name}. "INFY ఓపెన్ చెయ్యి" లేదా "INFY 500 కొనండి" అనండి.`,
  };
  const k = (userProfile.ttsLang || "en-IN").slice(0, 2);
  setTimeout(() => {
    // if chosen lang has no voice, TTS was set to an English voice – still greet.
    speak(greetMap[k] || greetMap["en"], { rate: 1.02 });
  }, 160);
}
bootBtn?.addEventListener("click", dismissBoot);
const AUTO_INIT = false; // required by autoplay policies

/* ==================== Mode Toggle ==================== */
const btnManual = $("#btnManual"),
  btnAuto = $("#btnAuto");
function setMode(name) {
  if (name === "Manual") {
    btnManual?.classList.add("active");
    btnAuto?.classList.remove("active");
  } else {
    btnAuto?.classList.add("active");
    btnManual?.classList.remove("active");
  }
  log("MODE", `Switched to ${name}`);
  speak(`Switched to ${name}.`, { rate: 1.02 });
}
btnManual?.addEventListener("click", () => setMode("Manual"));
btnAuto?.addEventListener("click", () => setMode("Auto-Pilot"));

/* ==================== Confidence + Arc Reactor ==================== */
const confFill = $("#confFill");
const arcCore = $("#arcCore");
function setConfidence(p) {
  const pct = Math.max(0, Math.min(100, Math.round(p)));
  if (confFill) confFill.style.width = pct + "%";
  const mult = 0.8 + (pct / 100) * 0.8;
  document.documentElement.style.setProperty("--pulse-mult", mult.toFixed(2));
  if (arcCore) {
    arcCore.style.boxShadow = `0 0 ${24 * mult}px rgba(180,255,255,.85),
                               0 0 ${80 * mult}px rgba(0,240,255,.55) inset,
                               0 0 ${140 * mult}px rgba(0,240,255,.35) inset`;
  }
}
setConfidence(62);

/* ==================== Chart: NAV + Sentiment Zones (decluttered axes) ==================== */
let chart = null,
  lastSymbol = "INFY";
const nf = new Intl.NumberFormat("en-IN"); // commas: 10,000 → 10,000
function genSeries(len = 80, start = 100) {
  const out = [];
  let v = start;
  for (let i = 0; i < len; i++) {
    v = Math.max(70, v + (Math.random() - 0.45) * 2.15);
    out.push(+v.toFixed(2));
  }
  return out;
}
function renderChart(symbol) {
  const cv = $("#chartCanvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const labels = Array.from({ length: 80 }, (_, i) => `-${80 - i}`);
  const data = genSeries(80, 100 + Math.random() * 8);

  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const variance =
    data.reduce((a, x) => a + Math.pow(x - mean, 2), 0) / data.length;
  const sd = Math.sqrt(variance);
  const lowZone = mean - sd * 0.9;
  const highZone = mean + sd * 0.9;

  const last = data[data.length - 1];
  const conf = Math.max(5, Math.min(100, 50 + (last - mean) * 4.2));
  setConfidence(conf);

  const gradient = ctx.createLinearGradient(0, 0, 0, 420);
  gradient.addColorStop(0, "rgba(120,240,255,0.28)");
  gradient.addColorStop(0.5, "rgba(120,240,255,0.10)");
  gradient.addColorStop(1, "rgba(120,240,255,0.02)");

  const cfg = {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: `${symbol} NAV`,
          data,
          borderColor: "#bff6ff",
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.28,
          fill: true,
          backgroundColor: gradient,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      layout: { padding: { bottom: 8, left: 2, right: 2, top: 4 } },
      scales: {
        x: {
          grid: { color: "rgba(255,255,255,0.06)" },
          ticks: {
            color: "#cfe7ff",
            autoSkip: true,
            maxTicksLimit: 6,
            maxRotation: 0,
            callback: (v, idx) => (idx % 10 === 0 ? labels[idx] : ""), // reduce clutter
            font: { size: 10 },
          },
        },
        y: {
          grid: { color: "rgba(255,255,255,0.06)" },
          ticks: {
            color: "#cfe7ff",
            callback: (v) => nf.format(v),
            maxTicksLimit: 6,
            font: { size: 10 },
          },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${nf.format(ctx.parsed.y)}`,
            afterBody: (items) => {
              const v = items[0].parsed.y;
              const zone =
                v < lowZone ? "Bearish" : v > highZone ? "Bullish" : "Neutral";
              return `Sentiment: ${zone}`;
            },
          },
        },
        annotation: {
          annotations: {
            low: {
              type: "box",
              yMin: 0,
              yMax: lowZone,
              backgroundColor: "rgba(255,80,120,0.10)",
              borderWidth: 0,
            },
            mid: {
              type: "box",
              yMin: lowZone,
              yMax: highZone,
              backgroundColor: "rgba(255,255,120,0.07)",
              borderWidth: 0,
            },
            high: {
              type: "box",
              yMin: highZone,
              yMax: 9999,
              backgroundColor: "rgba(120,255,180,0.10)",
              borderWidth: 0,
            },
          },
        },
      },
    },
  };

  try {
    if (chart) chart.destroy();
    chart = new Chart(ctx, cfg);
    log("CHART", `Rendered ${symbol} • confidence ${Math.round(conf)}%`);
  } catch {
    log("ERROR", "Chart failed to render (CDN blocked or offline).");
  }
}
renderChart(lastSymbol);

/* ==================== Sector selection ==================== */
$("#sectors")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".holo-btn");
  if (!btn) return;
  const r = document.createElement("span");
  r.className = "ripple";
  const rect = btn.getBoundingClientRect();
  r.style.left = e.clientX - rect.left + "px";
  r.style.top = e.clientY - rect.top + "px";
  btn.appendChild(r);
  setTimeout(() => r.remove(), 650);

  const sym = btn.dataset.sym;
  lastSymbol = sym;
  renderChart(sym);
  speak(`Opening ${sym}.`, { rate: 1.02 });
});

/* ===== Language selector (robust, with TTS fallback) ===== */
$("#langSelect")?.addEventListener("change", async (e) => {
  const lang = e.target.value || "en-IN";
  userProfile.asrLang = lang;
  userProfile.ttsLang = lang;
  saveProfile();

  if (rec) rec.lang = userProfile.asrLang;

  const ok = await setVoiceFor(lang);
  if (ok) {
    // Speak in requested language if supported; otherwise English fallback
    const k = lang.slice(0, 2);
    const msg = {
      en: "Language set.",
      hi: "भाषा सेट हो गई है।",
      ta: "மொழி அமைக்கப்பட்டது.",
      te: "భాష సెట్ అయింది.",
    };
    speak(ok ? msg[k] || msg["en"] : "Language set (voice fallback).", {
      rate: 1.02,
    });
  } else {
    log(
      "VOICE",
      "No TTS voices available – falling back to default device voice."
    );
  }
});

/* ==================== Voice Recognition (Web Speech API) ==================== */
const transcript = $("#transcript");
function initRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    log("VOICE", "SpeechRecognition not supported in this browser");
    return null;
  }
  const r = new SR();
  r.lang = userProfile.asrLang || "en-IN";
  r.interimResults = true;
  r.continuous = true;

  r.onresult = (e) => {
    let interim = "",
      final = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) final += t;
      else interim += t;
    }
    if (transcript) transcript.textContent = final || interim || "…";
    if (final) handleCommand(final.toLowerCase());
  };
  r.onerror = (ev) => {
    log("VOICE", `Error: ${ev.error || "unknown"}`);
    if (ev.error === "not-allowed")
      speak(
        "Microphone permission denied. Please allow mic and tap Speak again.",
        { rate: 1.02 }
      );
  };
  r.onend = () => {
    listening = false;
    log("VOICE", "Stopped listening.");
    if (autoRestart && userRequestedMic) {
      setTimeout(() => {
        try {
          r.start();
          listening = true;
          log("VOICE", "Listening…");
        } catch {}
      }, 300);
    }
  };
  return r;
}

function startListening(silent = false) {
  userRequestedMic = true;
  if (listening) return;
  if (!rec) rec = initRecognition();
  if (!rec) {
    if (!silent) speak("Voice recognition not available in this browser.");
    return;
  }
  try {
    rec.lang = userProfile.asrLang || "en-IN";
    rec.start();
    listening = true;
    log("VOICE", "Listening…");
    if (!silent) {
      beep(740, 120, 0.0009);
      const onText = {
        en: "Voice activated. I’m listening.",
        hi: "वॉइस सक्रिय। मैं सुन रहा हूँ।",
        ta: "வாய்ஸ் செயல்படுத்தப்பட்டது. கேட்டு கொண்டிருக்கிறேன்.",
        te: "వాయిస్ యాక్టివ్. నేను వింటున్నాను.",
      };
      const k = (userProfile.ttsLang || "en-IN").slice(0, 2);
      speak(onText[k] || onText["en"], { rate: 1.02 });
    }
  } catch {
    log("VOICE", "Start failed (maybe already running)");
  }
}
function stopListening() {
  autoRestart = false;
  userRequestedMic = false;
  if (rec && listening) {
    try {
      rec.stop();
    } catch {}
  } else log("VOICE", "Not listening.");
}
$("#btnSpeak")?.addEventListener("click", () => {
  autoRestart = true;
  startListening(false);
});
$("#btnStop")?.addEventListener("click", stopListening);

/* ===== Simple Name Catcher ===== */
function maybeCaptureName(text) {
  const m = text.match(
    /\b(call me|my name is|i am|i'm|this is)\s+([a-zA-Z]{2,30})\b/i
  );
  if (m) {
    const name = m[2][0].toUpperCase() + m[2].slice(1);
    userProfile.name = name;
    saveProfile();
    try {
      localStorage.setItem("jarvis.name.set", "1");
    } catch {}
    speak(`Got it. Hello, ${name}.`);
    return true;
  }
  return false;
}

/* ===== Natural Language Intent Parser ===== */
const VALID = ["INFY", "TCS", "HDFC", "RELI", "SBIN", "ITC"];
const symNorm = (s) => s.toUpperCase().replace(/[^A-Z]/g, "");
const wordNumber = (w) =>
  ({
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    hundred: 100,
    thousand: 1000,
  }[w] || null);
function parseQuantity(s) {
  s = s.toLowerCase().trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const parts = s.split(/\s+/);
  let total = 0,
    current = 0;
  for (const p of parts) {
    const n = wordNumber(p);
    if (n === 100 || n === 1000) {
      current = (current || 1) * n;
      total += current;
      current = 0;
    } else if (n) {
      current += n;
    }
  }
  total += current;
  return total || null;
}
function bestSymbolFromText(t) {
  const alt = {
    infosys: "INFY",
    "tata consultancy": "TCS",
    tcs: "TCS",
    hdfc: "HDFC",
    reliance: "RELI",
    "state bank": "SBIN",
    sbin: "SBIN",
    itc: "ITC",
  };
  for (const k in alt) if (t.includes(k)) return alt[k];
  const m = t.match(/\b([a-z]{3,5})\b/i);
  if (m) return symNorm(m[1]);
  return null;
}

function handleCommand(text) {
  text = text.toLowerCase().trim();

  if (maybeCaptureName(text)) return;

  if (/\b(help|what can you do|commands|options)\b/.test(text)) {
    const msg = {
      en: "You can say things like: Open Infosys, Show TCS, Buy INFY 500, Sell Reliance 200, Switch to Auto, What's confidence. I also understand: 'buy five hundred INFY', 'please open State Bank'.",
      hi: "आप कह सकते हैं: इंफोसिस खोलो, टीसीएस दिखाओ, इंफी 500 खरीदो, रिलायंस 200 बेचो, ऑटो मोड चालू करो, कॉन्फिडेंस क्या है।",
      ta: "இப்படி சொல்லலாம்: இன்ஃபோசிஸ் திற, TCS காட்டு, INFY 500 வாங்கு, Reliance 200 வில், Auto-க்கு மாற்று, Confidence என்ன.",
      te: "ఇలా చెప్పండి: ఇన్ఫోసిస్ ఓపెన్ చెయి, TCS చూపించు, INFY 500 కొనండి, రిలయన్స్ 200 అమ్మండి, ఆటో మోడ్ కు మార్చు, కాన్ఫిడెన్స్ ఎంత.",
    };
    const k = (userProfile.ttsLang || "en-IN").slice(0, 2);
    speak(msg[k] || msg["en"]);
    return;
  }

  if (
    /\b(auto|autopilot|automatic)\b/.test(text) &&
    /\b(switch|mode|turn|go)\b/.test(text)
  ) {
    setMode("Auto-Pilot");
    return;
  }
  if (/\b(manual)\b/.test(text) && /\b(switch|mode|turn|go)\b/.test(text)) {
    setMode("Manual");
    return;
  }

  if (/\b(confidence|status|how are we doing|what's the status)\b/.test(text)) {
    const width = parseFloat(getComputedStyle($("#confFill")).width);
    const total = parseFloat(getComputedStyle($(".conf")).width) || 1;
    const pct = Math.round((width / total) * 100);
    speak(`Current confidence is ${pct} percent.`, { rate: 1.02 });
    log("SYSTEM", `Confidence query → ${pct}%`);
    return;
  }

  if (/\b(open|select|show|display)\b/.test(text)) {
    const s = bestSymbolFromText(text);
    if (s && VALID.includes(s)) {
      lastSymbol = s;
      renderChart(s);
      speak(`Opening ${s}.`, { rate: 1.02 });
      return;
    }
  }

  if (
    /\b(buy|purchase|accumulate)\b/.test(text) ||
    /\b(sell|offload|exit|reduce)\b/.test(text)
  ) {
    const side = /\b(buy|purchase|accumulate)\b/.test(text) ? "buy" : "sell";
    let s = bestSymbolFromText(text);
    let qty = null;
    const numDigit = text.match(/\b(\d{1,6})\b/);
    if (numDigit) qty = parseInt(numDigit[1], 10);
    else {
      const numWord = text.match(
        /\b(one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand)(?:\s+(hundred|thousand))?\b/
      );
      if (numWord) qty = parseQuantity(numWord[0]);
    }
    if (s && VALID.includes(s) && qty && qty > 0) {
      lastSymbol = s;
      renderChart(s);
      const conf = 65 + Math.random() * 25;
      setConfidence(conf);
      log(
        "TRADE",
        `${side.toUpperCase()} ${s} x${qty} • confidence ${Math.round(conf)}%`
      );
      const say = userProfile.ttsLang.startsWith("en")
        ? `${side} order for ${s} quantity ${qty} prepared. Confidence ${Math.round(
            conf
          )} percent.`
        : `${s} ${qty} ${
            side === "buy" ? "खरीद" : "बिक्री"
          } ऑर्डर तैयार। आत्मविश्वास ${Math.round(conf)} प्रतिशत।`;
      speak(say, { rate: 1.02 });
      return;
    }
  }

  if (/\b(hi|hello|hey)\b/.test(text)) {
    speak(`Hello ${userProfile.name}.`);
    return;
  }
  if (/\b(thank(s)?|great|nice|good)\b/.test(text)) {
    speak("Any time.");
    return;
  }

  speak(
    "I didn't catch that. Say Help to hear examples like: Buy INFY 500 or Open Reliance."
  );
}

/* ==================== Initial Logs ==================== */
[
  "Loading voice engine…",
  "Activating chart module…",
  "Wiring audit tab…",
  "Establishing cockpit visuals…",
].forEach((t, i) => setTimeout(() => log("SYSTEM", t), i * 80));
log("SYSTEM", "Telemetry nominal; secure uplink established");
