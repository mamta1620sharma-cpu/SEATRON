/* Nova AI Studio Frontend Controller */

(function () {
  const STORAGE_CHATS = "nova_ai_chats_v1";
  const STORAGE_SETTINGS = "nova_ai_settings_v1";
  const STORAGE_THEME = "nova_ai_theme_v1";

  const PERSONA_PROMPTS = {
    general:
      "You are SEATRON, an extraordinarily helpful, versatile AI assistant like ChatGPT. You can answer questions, write & explain code, brainstorm, analyze attached files/images, respond to voice commands, and direct 3D animated videos.",
    coder:
      "You are SEATRON in Full-Stack Code Mode. Write clean, complete, runnable code with clear explanations. When building web UIs, prefer single-file HTML/CSS/JS blocks tagged ```html so the user can launch Live Preview immediately.",
    director:
      "You are SEATRON, a 3D Animation & Video Director. Help design captivating animated scenes, camera angles, lighting, and visual storytelling.",
    tutor:
      "You are SEATRON in Tutor Mode. Explain concepts step-by-step with intuitive analogies, examples, and quick comprehension checks.",
    writer:
      "You are SEATRON in Creative Writer Mode. Craft vivid, engaging stories, scripts, essays, and copy.",
  };

  const defaultSettings = {
    provider: "independent",
    geminiKey: "",
    geminiModel: "gemini-3.5-flash-lite",
    geminiImageModel: "gemini-2.5-flash-image",
    geminiVeoModel: "veo-2.0-generate-001",
    groqKey: "",
    groqModel: "openai/gpt-oss-120b",
    openaiKey: "",
    openaiModel: "gpt-4o-mini",
    customBaseUrl: "http://localhost:11434/v1",
    customModel: "llama3.2",
    customKey: "",
    elevenLabsKey: "",
    elevenLabsVoiceId: "2gPFXx8pN3Avh27Dw5Ma",
    voiceReplyEnabled: true,
    googleGrounding: true,
    temperature: 0.7,
    customSystemPrompt: "",
    hasServerGeminiKey: false,
    hasServerGroqKey: false,
    hasServerOpenaiKey: false,
    hasServerElevenLabsKey: false,
  };

  let settings = loadSettings();
  let chats = loadChats();
  let activeChatId = null;
  let activeMode = "auto";
  let pendingAttachments = [];
  let isBusy = false;

  // Video Studio state
  let currentScript = window.NovaVideoEngine.generateScriptFromPrompt(
    "Orbiting 3D solar system with glowing orange sun and rings",
    "seatron",
    10
  );
  let videoPlaying = true;
  let videoTime = 0;
  let lastFrameTs = performance.now();

  activeChatId = chats[0]?.id || createNewChat(false);

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || "{}");
      const merged = { ...defaultSettings, ...saved };
      if (!merged.geminiModel || merged.geminiModel === "gemini-2.5-flash" || merged.geminiModel === "gemini-2.0-flash") {
        merged.geminiModel = "gemini-3.5-flash-lite";
      }
      if (!merged.groqModel || merged.groqModel === "llama-3.3-70b-versatile") {
        merged.groqModel = "openai/gpt-oss-120b";
      }
      return merged;
    } catch (_) {
      return { ...defaultSettings };
    }
  }

  function saveSettingsLocal() {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }

  function loadChats() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_CHATS) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveChats() {
    localStorage.setItem(STORAGE_CHATS, JSON.stringify(chats.slice(0, 40)));
  }

  function createNewChat(render = true) {
    const id = "chat_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const chat = { id, title: "New Chat", messages: [] };
    chats.unshift(chat);
    activeChatId = id;
    saveChats();
    if (render) {
      renderChatHistory();
      renderMessages();
      switchView("chat");
    }
    return id;
  }

  function getActiveChat() {
    let chat = chats.find((c) => c.id === activeChatId);
    if (!chat) {
      activeChatId = createNewChat(false);
      chat = chats.find((c) => c.id === activeChatId);
    }
    return chat;
  }

  function switchView(viewName) {
    document.querySelectorAll(".mode-tab").forEach((b) => {
      const isMatch = b.dataset.view === viewName;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-selected", String(isMatch));
    });
    document.querySelectorAll(".view-panel").forEach((p) => {
      p.classList.toggle("active", p.id === "view-" + viewName);
    });
  }

  function updateProviderUI() {
    const dot = $("providerDot");
    const text = $("providerStatusText");
    const badge = $("activeModelBadge");
    const banner = $("brainSetupBanner");
    if (settings.provider === "gemini") {
      dot.classList.add("live");
      text.textContent = "Gemini Brain";
      badge.textContent = settings.geminiModel || "gemini-3.5-flash-lite";
      if (banner) banner.hidden = true;
    } else if (settings.provider === "groq") {
      dot.classList.add("live");
      text.textContent = "Groq AI";
      badge.textContent = settings.groqModel || "openai/gpt-oss-120b";
      if (banner) banner.hidden = true;
    } else if (settings.provider === "openai") {
      dot.classList.add("live");
      text.textContent = "OpenAI API";
      badge.textContent = settings.openaiModel || "gpt-4o-mini";
      if (banner) banner.hidden = true;
    } else if (settings.provider === "custom") {
      dot.classList.add("live");
      text.textContent = "Custom Endpoint";
      badge.textContent = settings.customModel || "custom";
      if (banner) banner.hidden = true;
    } else {
      dot.classList.remove("live");
      text.textContent = "Basic Lookup Mode";
      badge.textContent = "Lookup Mode · Add Key";
      if (banner) banner.hidden = false;
    }
  }

  function renderChatHistory() {
    const list = $("chatHistoryList");
    list.innerHTML = "";
    chats.forEach((c) => {
      const item = document.createElement("div");
      item.className = "history-item" + (c.id === activeChatId ? " active" : "");
      item.innerHTML = `<span class="history-title"></span><button class="history-del" title="Delete chat">✕</button>`;
      item.querySelector(".history-title").textContent = c.title || "New Chat";
      item.addEventListener("click", (e) => {
        if (e.target.classList.contains("history-del")) return;
        activeChatId = c.id;
        renderChatHistory();
        renderMessages();
        switchView("chat");
      });
      item.querySelector(".history-del").addEventListener("click", (e) => {
        e.stopPropagation();
        chats = chats.filter((x) => x.id !== c.id);
        if (activeChatId === c.id) {
          activeChatId = chats[0]?.id || createNewChat(false);
        }
        saveChats();
        renderChatHistory();
        renderMessages();
      });
      list.appendChild(item);
    });
  }

  function renderMessages() {
    const chat = getActiveChat();
    const container = $("messagesContainer");
    const welcome = $("welcomeScreen");
    container.innerHTML = "";

    if (!chat.messages.length) {
      welcome.hidden = false;
      return;
    }
    welcome.hidden = true;

    chat.messages.forEach((msg, idx) => {
      const row = document.createElement("div");
      row.className = "msg-row " + msg.role;

      const avatar = document.createElement("div");
      avatar.className = "msg-avatar";
      avatar.textContent = msg.role === "assistant" ? "✦" : "U";

      const bubble = document.createElement("div");
      bubble.className = "msg-bubble";

      if (msg.role === "assistant") {
        bubble.innerHTML = window.NovaMarkdown.render(msg.content || "");
      } else {
        const p = document.createElement("p");
        p.textContent = msg.content || "";
        bubble.appendChild(p);
      }

      if (msg.attachments && msg.attachments.length) {
        msg.attachments.forEach((att) => {
          if (att.kind === "image" && att.dataUrl) {
            const img = document.createElement("img");
            img.src = att.dataUrl;
            img.alt = att.name || "Uploaded image";
            img.className = "msg-image";
            bubble.appendChild(img);
          } else {
            const tag = document.createElement("div");
            tag.className = "att-pill";
            tag.textContent = "📄 " + (att.name || "file");
            bubble.appendChild(tag);
          }
        });
      }

      if (msg.generatedImage) {
        const img = document.createElement("img");
        img.src = msg.generatedImage;
        img.alt = "AI Generated Image";
        img.className = "msg-image";
        bubble.appendChild(img);
        const dl = document.createElement("a");
        dl.href = msg.generatedImage;
        dl.download = "seatron-image.png";
        dl.className = "btn-secondary btn-xs";
        dl.style.display = "inline-block";
        dl.style.marginTop = "8px";
        dl.textContent = "⬇ Download Image";
        bubble.appendChild(dl);
      }

      if (msg.videoScript) {
        bubble.appendChild(createInlineVideoCard(msg.videoScript, idx));
      }

      if (msg.sources && msg.sources.length) {
        const srcWrap = document.createElement("div");
        srcWrap.className = "msg-sources";
        msg.sources.slice(0, 6).forEach((s) => {
          const a = document.createElement("a");
          a.className = "source-chip";
          a.href = s.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = "🔗 " + (s.title || "Source").slice(0, 44);
          srcWrap.appendChild(a);
        });
        bubble.appendChild(srcWrap);
      }

      if (msg.role === "assistant" && msg.content) {
        const actions = document.createElement("div");
        actions.className = "msg-actions";
        const speakBtn = document.createElement("button");
        speakBtn.className = "msg-action-btn";
        speakBtn.textContent = "🔊 Read Aloud";
        speakBtn.addEventListener("click", () => speakText(msg.content));
        const copyBtn = document.createElement("button");
        copyBtn.className = "msg-action-btn";
        copyBtn.textContent = "📋 Copy Reply";
        copyBtn.addEventListener("click", () => {
          navigator.clipboard?.writeText(msg.content);
          copyBtn.textContent = "✓ Copied";
          setTimeout(() => (copyBtn.textContent = "📋 Copy Reply"), 1200);
        });
        actions.appendChild(speakBtn);
        actions.appendChild(copyBtn);
        bubble.appendChild(actions);
      }

      row.appendChild(avatar);
      row.appendChild(bubble);
      container.appendChild(row);
    });

    bindCodeButtons(container);
    const scroll = $("chatScroll");
    scroll.scrollTop = scroll.scrollHeight;
  }

  function createInlineVideoCard(script, msgIdx) {
    const card = document.createElement("div");
    card.className = "inline-video-card";

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    card.appendChild(canvas);

    const ctrls = document.createElement("div");
    ctrls.className = "inline-video-controls";

    let playing = true;
    let t = 0;
    let last = performance.now();

    function loop(now) {
      if (!document.body.contains(canvas)) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (playing) t += dt;
      window.NovaVideoEngine.renderFrame(canvas.getContext("2d"), canvas.width, canvas.height, script, t);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    const playBtn = document.createElement("button");
    playBtn.className = "btn-secondary btn-xs";
    playBtn.textContent = "⏸ Pause";
    playBtn.addEventListener("click", () => {
      playing = !playing;
      playBtn.textContent = playing ? "⏸ Pause" : "▶ Play";
    });

    const openStudioBtn = document.createElement("button");
    openStudioBtn.className = "btn-secondary btn-xs";
    openStudioBtn.textContent = "🎬 Open in MULTIPLEX";
    openStudioBtn.addEventListener("click", () => {
      loadScriptIntoStudio(script);
      switchView("video");
    });

    const exportBtn = document.createElement("button");
    exportBtn.className = "btn-primary btn-xs";
    exportBtn.textContent = "⬇ Export Video (.webm)";
    exportBtn.addEventListener("click", async () => {
      exportBtn.disabled = true;
      exportBtn.textContent = "Rendering...";
      try {
        const blob = await window.NovaVideoEngine.exportWebm(canvas, script, false, (p) => {
          exportBtn.textContent = `Rendering ${Math.round(p * 100)}%`;
        });
        triggerDownload(blob, `seatron-video-${msgIdx}.webm`);
      } catch (err) {
        alert(err.message);
      } finally {
        exportBtn.disabled = false;
        exportBtn.textContent = "⬇ Export Video (.webm)";
      }
    });

    ctrls.appendChild(playBtn);
    ctrls.appendChild(openStudioBtn);
    ctrls.appendChild(exportBtn);
    card.appendChild(ctrls);
    return card;
  }

  function bindCodeButtons(root) {
    root.querySelectorAll(".copy-code-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const codeEl = document.getElementById(btn.dataset.codeId);
        if (codeEl) {
          navigator.clipboard?.writeText(codeEl.textContent || "");
          btn.textContent = "Copied!";
          setTimeout(() => (btn.textContent = "Copy"), 1200);
        }
      });
    });
    root.querySelectorAll(".preview-code-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const codeEl = document.getElementById(btn.dataset.codeId);
        if (codeEl) {
          $("livePreviewFrame").srcdoc = codeEl.textContent || "";
          $("previewModal").hidden = false;
        }
      });
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function pickVillainVoice() {
    const voices = window.speechSynthesis?.getVoices?.() || [];
    if (!voices.length) return null;
    const preferred = [
      /david/i,
      /george/i,
      /daniel/i,
      /guy/i,
      /mark/i,
      /arthur/i,
      /ryan/i,
      /male/i,
    ];
    for (const rx of preferred) {
      const match = voices.find((v) => rx.test(v.name) && /^en/i.test(v.lang));
      if (match) return match;
    }
    return voices.find((v) => /^en/i.test(v.lang)) || voices[0];
  }

  let activeAudioEl = null;
  let isAiSpeaking = false;
  let replyDistortUntil = 0;
  let audioAnalyser = null;
  let audioFreqData = null;

  function triggerReplyDistortion(ms = 1400) {
    replyDistortUntil = Math.max(replyDistortUntil, performance.now() + ms);
  }

  function stopSpeaking() {
    isAiSpeaking = false;
    replyDistortUntil = 0;
    $("voiceSphereBtn")?.classList.remove("speaking");
    window.speechSynthesis?.cancel();
    if (activeAudioEl) {
      try {
        activeAudioEl.pause();
        activeAudioEl.src = "";
      } catch (_) {}
      activeAudioEl = null;
    }
  }

  function initVoiceSphere() {
    const canvas = $("voiceSphereCanvas");
    const btn = $("voiceSphereBtn");
    if (!canvas || !btn) return;
    const ctx = canvas.getContext("2d");

    // Generate evenly distributed 3D points on a unit sphere (Fibonacci lattice)
    const numPts = 115;
    const points = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < numPts; i++) {
      const y = 1 - (i / (numPts - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      points.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        theta,
        phi: Math.acos(y),
      });
    }

    btn.addEventListener("click", () => {
      if (isAiSpeaking) {
        stopSpeaking();
      } else {
        triggerReplyDistortion(900);
      }
    });

    let smoothEnergy = 0;
    function renderSphere(now) {
      const t = now / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      let targetEnergy = 0;
      if (audioAnalyser && audioFreqData && activeAudioEl && !activeAudioEl.paused) {
        audioAnalyser.getByteFrequencyData(audioFreqData);
        let sum = 0;
        for (let i = 0; i < 24; i++) sum += audioFreqData[i];
        targetEnergy = Math.min(1, (sum / (24 * 255)) * 2.1);
      } else if (isAiSpeaking) {
        targetEnergy = 0.55 + 0.35 * Math.sin(t * 14) * Math.cos(t * 6.5);
      } else if (now < replyDistortUntil) {
        targetEnergy = 0.45 * ((replyDistortUntil - now) / 1400);
      }

      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;
      btn.classList.toggle("speaking", smoothEnergy > 0.08 || isAiSpeaking);

      const rotY = t * (0.65 + smoothEnergy * 1.4);
      const rotX = 0.35 + Math.sin(t * 0.8) * 0.15;
      const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

      const projected = [];
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        // Spherical harmonic distortion when AI speaks or replies
        const wave =
          Math.sin(p.theta * 4 + t * 11) * Math.cos(p.phi * 3 - t * 8) * 0.28 +
          Math.sin(p.phi * 6 + t * 15) * 0.14;
        const rad = 1 + smoothEnergy * wave;

        const px = p.x * rad;
        const py = p.y * rad;
        const pz = p.z * rad;

        // Rotate Y then X
        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const scale = 2.6 / (3.2 - z2);
        projected.push({
          sx: w * 0.5 + x1 * scale * (w * 0.31),
          sy: h * 0.5 + y2 * scale * (h * 0.31),
          z: z2,
          r: Math.max(0.9, (1.45 + z2 * 0.75) * (1 + smoothEnergy * 0.3)),
          alpha: Math.max(0.22, Math.min(1, 0.58 + z2 * 0.42)),
        });
      }

      projected.sort((a, b) => a.z - b.z);
      for (const d of projected) {
        ctx.fillStyle = d.z > 0.35 && smoothEnergy > 0.12
          ? `rgba(196, 255, 174, ${d.alpha})`
          : `rgba(139, 224, 114, ${d.alpha})`;
        ctx.beginPath();
        ctx.arc(d.sx, d.sy, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(renderSphere);
    }
    requestAnimationFrame(renderSphere);
  }

  async function speakText(text, onDone = null) {
    stopSpeaking();
    const clean = text.replace(/```[\s\S]*?```/g, "code block").replace(/[#*_`]/g, "").trim();
    if (!clean) {
      if (onDone) onDone();
      return;
    }

    const hasElevenLabs = Boolean((settings.elevenLabsKey || "").trim() || settings.hasServerElevenLabsKey);
    if (hasElevenLabs) {
      try {
        const resp = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: clean.slice(0, 1200),
            voiceId: (settings.elevenLabsVoiceId || "2gPFXx8pN3Avh27Dw5Ma").trim(),
            elevenLabsKey: settings.elevenLabsKey || "",
          }),
        });
        if (resp.ok) {
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          activeAudioEl = audio;
          isAiSpeaking = true;
          try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
              const actx = new AudioCtx();
              const src = actx.createMediaElementSource(audio);
              audioAnalyser = actx.createAnalyser();
              audioAnalyser.fftSize = 64;
              audioFreqData = new Uint8Array(audioAnalyser.frequencyBinCount);
              src.connect(audioAnalyser);
              audioAnalyser.connect(actx.destination);
            }
          } catch (_) {}
          audio.onended = () => {
            isAiSpeaking = false;
            URL.revokeObjectURL(url);
            activeAudioEl = null;
            if (onDone) onDone();
          };
          audio.onerror = () => {
            isAiSpeaking = false;
            URL.revokeObjectURL(url);
            activeAudioEl = null;
            if (onDone) onDone();
          };
          await audio.play();
          return;
        }
      } catch (_) {
        isAiSpeaking = false;
      }
    }

    if (!("speechSynthesis" in window)) {
      triggerReplyDistortion(1400);
      if (onDone) onDone();
      return;
    }
    const utt = new SpeechSynthesisUtterance(clean.slice(0, 1200));
    const villainVoice = pickVillainVoice();
    if (villainVoice) utt.voice = villainVoice;
    // Deep, slow, commanding villain cadence
    utt.pitch = 0.55;
    utt.rate = 0.86;
    utt.volume = 1.0;
    utt.onstart = () => { isAiSpeaking = true; };
    utt.onboundary = () => { triggerReplyDistortion(320); };
    utt.onend = () => { isAiSpeaking = false; if (onDone) onDone(); };
    utt.onerror = () => { isAiSpeaking = false; if (onDone) onDone(); };
    isAiSpeaking = true;
    window.speechSynthesis.speak(utt);
  }

  function renderAttachments() {
    const bar = $("attachmentsBar");
    bar.innerHTML = "";
    pendingAttachments.forEach((att, idx) => {
      const pill = document.createElement("div");
      pill.className = "att-pill";
      pill.innerHTML = `<span>${att.kind === "image" ? "🖼" : "📄"} ${att.name}</span><button title="Remove">✕</button>`;
      pill.querySelector("button").addEventListener("click", () => {
        pendingAttachments.splice(idx, 1);
        renderAttachments();
      });
      bar.appendChild(pill);
    });
  }

  function handleFiles(files) {
    Array.from(files).forEach((file) => {
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result;
          const base64 = String(dataUrl).split(",")[1] || "";
          pendingAttachments.push({
            kind: "image",
            name: file.name,
            mimeType: file.type,
            base64,
            dataUrl,
          });
          renderAttachments();
        };
        reader.readAsDataURL(file);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          pendingAttachments.push({
            kind: "text",
            name: file.name,
            mimeType: file.type || "text/plain",
            textContent: String(reader.result).slice(0, 40000),
          });
          renderAttachments();
        };
        reader.readAsText(file);
      }
    });
  }

  function buildSystemPrompt() {
    const persona = PERSONA_PROMPTS[$("personaSelect").value] || PERSONA_PROMPTS.general;
    const extra = (settings.customSystemPrompt || "").trim();
    return extra ? `${persona}\n\nAdditional user instructions:\n${extra}` : persona;
  }

  function getActiveApiKeyAndModel() {
    if (settings.provider === "gemini") {
      return {
        provider: "gemini",
        apiKey: settings.geminiKey,
        model: settings.geminiModel || "gemini-3.5-flash-lite",
      };
    }
    if (settings.provider === "groq") {
      return {
        provider: "groq",
        apiKey: settings.groqKey,
        model: settings.groqModel || "openai/gpt-oss-120b",
      };
    }
    if (settings.provider === "openai") {
      return {
        provider: "openai",
        apiKey: settings.openaiKey,
        model: settings.openaiModel || "gpt-4o-mini",
      };
    }
    if (settings.provider === "custom") {
      return {
        provider: "custom",
        apiKey: settings.customKey,
        model: settings.customModel || "llama3.2",
        baseUrl: settings.customBaseUrl || "http://localhost:11434/v1",
      };
    }
    return { provider: "independent" };
  }

  async function callChatAPI(messages, opts = {}) {
    const cfg = getActiveApiKeyAndModel();
    if (cfg.provider === "independent") {
      return null;
    }
    const resp = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: cfg.provider,
        apiKey: cfg.apiKey,
        model: cfg.model,
        baseUrl: cfg.baseUrl,
        messages,
        systemPrompt: opts.systemPrompt || buildSystemPrompt(),
        temperature: Number(settings.temperature ?? 0.7),
        jsonMode: Boolean(opts.jsonMode),
        googleGrounding: settings.googleGrounding !== false,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || "API request failed");
    }
    return { reply: data.reply, sources: data.sources || [] };
  }

  async function generateDemoImage(prompt) {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = 512;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, "#000000");
    g.addColorStop(0.5, "#112b10");
    g.addColorStop(1, "#040804");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);

    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 3 === 0 ? "rgba(147,232,122,0.55)" : "rgba(220,255,210,0.6)";
      const x = ((Math.sin(i * 19.3) * 10000) % 1 + 1) % 1 * c.width;
      const y = ((Math.cos(i * 41.7) * 10000) % 1 + 1) % 1 * c.height;
      ctx.beginPath();
      ctx.arc(x, y, (i % 4) + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    const orb = ctx.createRadialGradient(384, 240, 20, 384, 240, 160);
    orb.addColorStop(0, "#f2fff0");
    orb.addColorStop(0.35, "#aaf794");
    orb.addColorStop(0.7, "#3da828");
    orb.addColorStop(1, "rgba(61,168,40,0)");
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(384, 240, 160, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(4,8,4,0.78)";
    ctx.fillRect(24, c.height - 76, c.width - 48, 52);
    ctx.fillStyle = "#bbfca8";
    ctx.font = "600 18px Inter, Segoe UI, sans-serif";
    ctx.fillText("SEATRON Artwork: " + prompt.slice(0, 56), 40, c.height - 44);
    return c.toDataURL("image/png");
  }

  async function generateImage(prompt) {
    const cfg = getActiveApiKeyAndModel();
    if (cfg.provider === "gemini" || cfg.provider === "openai") {
      const resp = await fetch("/api/image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: cfg.provider,
          apiKey: cfg.apiKey,
          model: cfg.provider === "gemini" ? settings.geminiImageModel : "dall-e-3",
          prompt,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Image generation failed");
      return data.dataUrl;
    }
    return generateDemoImage(prompt);
  }

  async function generateAISceneScript(prompt, style, duration) {
    const cfg = getActiveApiKeyAndModel();
    if (cfg.provider === "independent") {
      return window.NovaVideoEngine.generateScriptFromPrompt(prompt, style, duration);
    }

    const directorPrompt = `Generate a JSON 3D animation script for our Canvas 3D engine.
Prompt: "${prompt}"
Style: "${style}" (cyber|cosmos|sunset|minimal|playful)
Total duration seconds: ${duration}

Return ONLY valid JSON matching this schema:
{
  "title": "SHORT TITLE",
  "style": "${style}",
  "duration": ${duration},
  "palette": ["#060814", "#7c5cff", "#00d4ff", "#ff3b9a"],
  "scenes": [
    {
      "name": "Scene 1",
      "duration": ${Math.max(2, Math.floor(duration / 2))},
      "caption": "BOLD TITLE",
      "subcaption": "Short subtitle",
      "camera": { "orbitSpeed": 0.6, "zoom": 1.05, "tilt": 0.28 },
      "objects": [
        { "type": "starfield", "color": "#ffffff", "count": 140 },
        { "type": "grid", "color": "#7c5cff", "y": 2.1 },
        { "type": "rocket|planet|ring|cube|pyramid|crystal|particles", "color": "#00d4ff", "accent": "#ff3b9a", "size": 1.3, "x": 0, "y": 0, "z": 0, "spin": 1.0, "orbitRadius": 0, "rings": false, "rise": false }
      ]
    }
  ]
}`;

    try {
      const res = await callChatAPI([{ role: "user", content: directorPrompt }], {
        systemPrompt: "You are a 3D motion graphics JSON director. Output strictly valid JSON only.",
        jsonMode: true,
      });
      const reply = res?.reply || "";
      const cleaned = reply.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length) {
        return parsed;
      }
    } catch (_) {}

    return window.NovaVideoEngine.generateScriptFromPrompt(prompt, style, duration);
  }

  function demoReplyForPrompt(text) {
    const lower = text.toLowerCase();
    if (/calculator|html|app|website|game|button/.test(lower)) {
      return `Here is an interactive app you can run right now! Click **▶ Run Preview** on the code block below:

\`\`\`html
<!DOCTYPE html>
<html>
<head>
<style>
  body { margin: 0; height: 100vh; display: grid; place-items: center; background: #000000; color: #f2fff0; font-family: system-ui; }
  .calc { background: #0b0e0b; border: 1px solid #2a5e25; padding: 18px; border-radius: 16px; width: 260px; box-shadow: 0 12px 35px rgba(0,0,0,0.7); }
  input { width: 100%; box-sizing: border-box; font-size: 1.5rem; text-align: right; padding: 10px; border-radius: 10px; border: none; background: #040604; color: #aaf794; margin-bottom: 12px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  button { padding: 12px; border: none; border-radius: 10px; background: #132212; color: #f2fff0; font-size: 1rem; cursor: pointer; }
  button:hover { background: #93e87a; color: #000000; }
</style>
</head>
<body>
  <div class="calc">
    <input id="disp" value="0" readonly />
    <div class="grid">
      <button onclick="add('7')">7</button><button onclick="add('8')">8</button><button onclick="add('9')">9</button><button onclick="add('/')">/</button>
      <button onclick="add('4')">4</button><button onclick="add('5')">5</button><button onclick="add('6')">6</button><button onclick="add('*')">*</button>
      <button onclick="add('1')">1</button><button onclick="add('2')">2</button><button onclick="add('3')">3</button><button onclick="add('-')">-</button>
      <button onclick="clr()">C</button><button onclick="add('0')">0</button><button onclick="eq()">=</button><button onclick="add('+')">+</button>
    </div>
  </div>
  <script>
    const d = document.getElementById('disp');
    function add(v) { d.value = d.value === '0' ? v : d.value + v; }
    function clr() { d.value = '0'; }
    function eq() { try { d.value = Function('return (' + d.value + ')')(); } catch { d.value = 'Err'; } }
  </script>
</body>
</html>
\`\`\`

> **Tip:** You're currently in **Demo Sandbox** mode. Open **API Keys & Settings** to connect your **Gemini** or **OpenAI** key for unlimited live ChatGPT-grade answers, vision, and Veo cloud video!`;
    }

    if (/neural network|quantum|explain|how does/.test(lower)) {
      return `Great question! Here is a clear breakdown:

1. **Core Idea**: Think of a neural network like a team of students learning to recognize cats in photos. Each layer looks for slightly bigger clues—edges first, then ears and whiskers, then the full shape.
2. **Feedback Loop**: Every time it guesses wrong, an error score (*loss*) tells each connection how much to adjust its weight (*backpropagation*).
3. **Scale**: Repeating this across millions of examples produces a model that can write, reason, and code.

Want me to turn this into a **3D animated explainer video** or connect a live **Gemini / OpenAI** key in Settings?`;
    }

    return `I received: **"${text}"**

SEATRON is running in **Demo Sandbox** mode right now, so I can immediately:
- **Voice Commands**: Click **🎙 Voice Command** or **🎤** and say *"Seatron, open video studio"* or *"Make a 3D animated video of a rocket launching to Mars"*.
- **Make 3D Animated Videos**: Try asking *"Make a 3D animated video of a rocket launching to Mars"* or open **🎬 3D Video Studio**.
- **Build & Preview HTML/JS Apps**: Try *"Build an interactive calculator in HTML"*.
- **Generate Artwork**: Prefix with \`/image\` or open **🎨 Image Creator**.

To unlock full ChatGPT-level reasoning on *any* topic, click **API Keys & Settings** in the top-right and paste a **Gemini** or **OpenAI** API key (or point to local **Ollama**).`;
  }

  async function sendMessage(overrideText = null) {
    if (isBusy) return;
    const input = $("chatInput");
    const text = (overrideText !== null ? overrideText : input.value).trim();
    if (!text && !pendingAttachments.length) return;

    const chat = getActiveChat();
    if (!chat.messages.length && text) {
      chat.title = text.slice(0, 36);
    }

    const userMsg = {
      role: "user",
      content: text,
      attachments: [...pendingAttachments],
    };
    chat.messages.push(userMsg);
    if (overrideText === null) {
      input.value = "";
      input.style.height = "auto";
    }
    pendingAttachments = [];
    renderAttachments();
    saveChats();
    renderChatHistory();
    renderMessages();

    isBusy = true;
    $("sendBtn").disabled = true;
    if ($("thinkingSplash")) $("thinkingSplash").hidden = false;

    const lower = text.toLowerCase();
    const wantsVideo =
      activeMode === "video" ||
      lower.startsWith("/video ") ||
      /\b(make|create|generate|render|build)\b.*\b(3d|animated|animation|video|movie|clip)\b/.test(lower);
    const wantsImage =
      activeMode === "image" ||
      lower.startsWith("/image ") ||
      /\b(make|create|generate|draw|paint)\b.*\b(image|picture|photo|artwork|logo|illustration)\b/.test(lower);

    try {
      let assistantReply = "";
      if (wantsVideo) {
        const cleanPrompt = text.replace(/^\/video\s+/i, "");
        const script = await generateAISceneScript(cleanPrompt, "seatron", 10);
        assistantReply = `I directed a **3D animated video** for **"${cleanPrompt}"**. You can play it below, open it in the **3D Video Studio** to customize scenes/styles, or click **Export Video (.webm)** to save it!`;
        chat.messages.push({
          role: "assistant",
          content: assistantReply,
          videoScript: script,
        });
      } else if (wantsImage) {
        const cleanPrompt = text.replace(/^\/image\s+/i, "");
        const dataUrl = await generateImage(cleanPrompt);
        assistantReply = `Here is your generated artwork for **"${cleanPrompt}"**:`;
        chat.messages.push({
          role: "assistant",
          content: assistantReply,
          generatedImage: dataUrl,
        });
      } else {
        const cfg = getActiveApiKeyAndModel();
        let sources = [];
        if (cfg.provider === "independent") {
          const lowerT = text.toLowerCase();
          if (/calculator/.test(lowerT)) {
            assistantReply = demoReplyForPrompt(text);
          } else {
            const history = chat.messages.slice(-12).map((m) => ({
              role: m.role,
              content: m.content,
            }));
            const kRes = await fetch("/api/independent-chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ prompt: text, messages: history }),
            });
            const kData = await kRes.json();
            assistantReply = kData.reply || demoReplyForPrompt(text);
            sources = kData.sources || [];
          }
          chat.messages.push({ role: "assistant", content: assistantReply, sources });
        } else {
          const history = chat.messages.slice(-16).map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments,
          }));
          const res = await callChatAPI(history);
          assistantReply = res?.reply || "(No response)";
          sources = res?.sources || [];
          chat.messages.push({ role: "assistant", content: assistantReply, sources });
        }
      }
      if (assistantReply) {
        triggerReplyDistortion(1500);
      }
      if (settings.voiceReplyEnabled !== false && assistantReply) {
        speakText(assistantReply, () => {
          if ($("handsFreeLoopCheck")?.checked && window.__seatronStartListening) {
            window.__seatronStartListening();
          }
        });
      }
    } catch (err) {
      chat.messages.push({
        role: "assistant",
        content: `⚠️ **Error:** ${err.message}\n\nCheck your API key/model in **API Keys & Settings**, or switch to **Basic Lookup** mode.`,
      });
    } finally {
      isBusy = false;
      $("sendBtn").disabled = false;
      if ($("thinkingSplash")) $("thinkingSplash").hidden = true;
      saveChats();
      renderMessages();
    }
  }

  function detectVisualKey(scene) {
    const objs = scene?.objects || [];
    if (objs.some((o) => o.type === "rocket")) return "rocket";
    if (objs.some((o) => o.type === "planet")) return "solar";
    if (objs.some((o) => o.type === "crystal")) return "crystal";
    if (objs.some((o) => o.type === "pyramid")) return "pyramid";
    return "cube";
  }

  function objectsForVisualKey(key, palette) {
    const p = palette || ["#000000", "#8be072", "#aaf794", "#3da828"];
    if (key === "rocket") {
      return [
        { type: "starfield", color: "#ffffff", count: 140 },
        { type: "grid", color: p[1], y: 2.2 },
        { type: "rocket", color: p[2], accent: p[1], size: 1.35, y: 0.4, rise: true },
        { type: "particles", color: p[3], count: 70, mode: "exhaust" },
      ];
    }
    if (key === "solar") {
      return [
        { type: "starfield", color: "#ffffff", count: 180 },
        { type: "planet", color: "#ffae38", accent: "#ff5e00", size: 1.25, glow: true },
        { type: "planet", color: p[2], size: 0.45, orbitRadius: 2.1, spin: 1.2 },
        { type: "planet", color: p[1], accent: p[3], size: 0.62, orbitRadius: 3.2, spin: 0.8, rings: true },
      ];
    }
    if (key === "crystal") {
      return [
        { type: "starfield", color: "#ffffff", count: 110 },
        { type: "grid", color: p[1], y: 2.0 },
        { type: "crystal", color: p[2], size: 1.45, spin: 1.2, floatAmp: 0.22 },
        { type: "ring", color: p[3], size: 2.1, spin: 0.9 },
        { type: "particles", color: p[2], count: 60, mode: "orbit" },
      ];
    }
    if (key === "pyramid") {
      return [
        { type: "starfield", color: "#ffffff", count: 120 },
        { type: "grid", color: p[3], y: 2.1 },
        { type: "pyramid", color: p[1], size: 1.35, spin: 1.1, floatAmp: 0.2 },
        { type: "particles", color: p[2], count: 75, mode: "orbit" },
      ];
    }
    return [
      { type: "starfield", color: "#ffffff", count: 110 },
      { type: "cube", color: p[1], size: 1.35, spin: 1.0 },
      { type: "ring", color: p[2], size: 2.2, spin: 1.3 },
      { type: "ring", color: p[3], size: 1.75, spin: -1.0 },
    ];
  }

  // Video Studio Loop & Handlers
  function loadScriptIntoStudio(script) {
    currentScript = script;
    const sc1 = script.scenes?.[0] || {};
    const sc2 = script.scenes?.[1] || sc1;
    if ($("simpleTitleInput")) $("simpleTitleInput").value = script.title || "";
    if ($("scene1CaptionInput")) $("scene1CaptionInput").value = sc1.caption || script.title || "";
    if ($("scene1VisualSelect")) $("scene1VisualSelect").value = detectVisualKey(sc1);
    if ($("scene2CaptionInput")) $("scene2CaptionInput").value = sc2.caption || "IN MOTION";
    if ($("scene2VisualSelect")) $("scene2VisualSelect").value = detectVisualKey(sc2);
    $("videoDurationInput").value = script.duration || 10;
    $("veoVideoPlayer").hidden = true;
    $("videoCanvas").hidden = false;
    videoTime = 0;
    videoPlaying = true;
    $("videoPlayPauseBtn").textContent = "⏸ Pause";
  }

  function applyAspectRatio(ratio) {
    const canvas = $("videoCanvas");
    if (ratio === "9:16") {
      canvas.width = 540;
      canvas.height = 960;
    } else if (ratio === "1:1") {
      canvas.width = 720;
      canvas.height = 720;
    } else {
      canvas.width = 960;
      canvas.height = 540;
    }
  }

  function studioLoop(now) {
    const dt = Math.min(0.05, (now - lastFrameTs) / 1000);
    lastFrameTs = now;
    const canvas = $("videoCanvas");
    const dur = currentScript?.duration || 10;

    if (videoPlaying && !canvas.hidden) {
      videoTime = (videoTime + dt) % dur;
      $("videoScrubber").value = String(Math.round((videoTime / dur) * 1000));
    }
    $("videoTimeLabel").textContent = `${videoTime.toFixed(1)}s / ${dur.toFixed(1)}s`;
    window.NovaVideoEngine.renderFrame(canvas.getContext("2d"), canvas.width, canvas.height, currentScript, videoTime);
    requestAnimationFrame(studioLoop);
  }

  function executeVoiceCommand(rawTranscript) {
    const cleaned = (rawTranscript || "").trim();
    if (!cleaned) return;

    // Strip optional wake word (including common speech-recognition variants of "Seatron") and trailing punctuation
    const cmd = cleaned
      .replace(/^(?:hey\s+|ok(?:ay)?\s+)?(?:seatron|citron|setron|siatron|c[\s-]?tron|sea\s*tron|see\s*tron)[,:\s]*/i, "")
      .replace(/[.!?,]+$/, "")
      .trim();
    const lower = cmd.toLowerCase();
    const hudStatus = $("voiceHudStatus");

    if (/^(?:please\s+)?(?:new chat|start (?:a )?new chat|clear chat)$/.test(lower)) {
      createNewChat(true);
      hudStatus.textContent = "Executed: New Chat";
      if (settings.voiceReplyEnabled !== false) speakText("Started a new chat.");
      return;
    }
    if (/(?:open|go to|show|switch to|launch)\s+(?:the\s+)?(?:(?:3d\s+)?video(?:\s+studio)?|multiplex)/.test(lower)) {
      switchView("video");
      hudStatus.textContent = "Executed: Opened MULTIPLEX";
      if (settings.voiceReplyEnabled !== false) speakText("Opening Multiplex.");
      return;
    }
    if (/(?:open|go to|show|switch to|launch)\s+(?:the\s+)?image(?:\s+creator|\s+studio)?/.test(lower)) {
      switchView("image");
      hudStatus.textContent = "Executed: Opened Image Creator";
      if (settings.voiceReplyEnabled !== false) speakText("Opening the Image Creator.");
      return;
    }
    if (/(?:open|go to|show|switch to)\s+(?:the\s+)?(?:ai\s+)?chat/.test(lower)) {
      switchView("chat");
      hudStatus.textContent = "Executed: Opened AI Chat";
      if (settings.voiceReplyEnabled !== false) speakText("Switched to AI Chat.");
      return;
    }
    if (/(?:open|show)\s+(?:the\s+)?(?:dashboard|sidebar|menu)/.test(lower)) {
      $("sidebar").classList.remove("collapsed");
      document.querySelector(".app-shell")?.classList.remove("sidebar-is-collapsed");
      hudStatus.textContent = "Executed: Opened Dashboard Sidebar";
      return;
    }
    if (/(?:close|hide)\s+(?:the\s+)?(?:dashboard|sidebar|menu)/.test(lower)) {
      $("sidebar").classList.add("collapsed");
      document.querySelector(".app-shell")?.classList.add("sidebar-is-collapsed");
      hudStatus.textContent = "Executed: Closed Dashboard Sidebar";
      return;
    }
    if (/(?:open|show)\s+(?:the\s+)?settings/.test(lower)) {
      syncSettingsModalFields();
      $("settingsModal").hidden = false;
      hudStatus.textContent = "Executed: Opened Settings";
      return;
    }
    if (/(?:close|hide)\s+(?:the\s+)?settings/.test(lower)) {
      $("settingsModal").hidden = true;
      hudStatus.textContent = "Executed: Closed Settings";
      return;
    }
    if (/(?:export|download|save)\s+(?:the\s+)?video/.test(lower)) {
      switchView("video");
      $("exportWebmBtn").click();
      hudStatus.textContent = "Executed: Exporting 3D Video";
      return;
    }
    if (/(?:dark mode|switch to dark)/.test(lower)) {
      document.documentElement.setAttribute("data-theme", "dark");
      localStorage.setItem(STORAGE_THEME, "dark");
      $("themeToggleBtn").textContent = "🌙";
      hudStatus.textContent = "Executed: Dark Mode";
      return;
    }
    if (/(?:light mode|switch to light)/.test(lower)) {
      document.documentElement.setAttribute("data-theme", "light");
      localStorage.setItem(STORAGE_THEME, "light");
      $("themeToggleBtn").textContent = "☀️";
      hudStatus.textContent = "Executed: Light Mode";
      return;
    }
    if (/(?:turn on|enable|start)\s+hands[\s-]?free/.test(lower)) {
      if ($("handsFreeLoopCheck")) $("handsFreeLoopCheck").checked = true;
      hudStatus.textContent = "Executed: Hands-Free Loop ON";
      return;
    }
    if (/(?:turn off|disable|stop)\s+hands[\s-]?free/.test(lower)) {
      if ($("handsFreeLoopCheck")) $("handsFreeLoopCheck").checked = false;
      hudStatus.textContent = "Executed: Hands-Free Loop OFF";
      return;
    }
    if (/(?:stop talking|be quiet|quiet|mute|silence|shut up)/.test(lower)) {
      stopSpeaking();
      hudStatus.textContent = "Executed: Silenced voice playback";
      return;
    }

    // Default: treat spoken input as a chat prompt / video / image request and send immediately
    switchView("chat");
    hudStatus.textContent = `Sending: "${cmd}"`;
    sendMessage(cmd);
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || "");
        resolve(res.split(",")[1] || "");
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function initVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const micBtn = $("micBtn");
    const topVoiceBtn = $("voiceCommandBtn");
    const hud = $("voiceHud");
    const hudStatus = $("voiceHudStatus");
    const hudTranscript = $("voiceHudTranscript");

    let activeStream = null;
    let activeRecorder = null;
    let vadRaf = null;
    let activeAudioCtx = null;

    const cleanupMediaCapture = () => {
      if (vadRaf) {
        cancelAnimationFrame(vadRaf);
        vadRaf = null;
      }
      if (activeAudioCtx) {
        try { activeAudioCtx.close(); } catch (_) {}
        activeAudioCtx = null;
      }
      if (activeStream) {
        activeStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
        activeStream = null;
      }
      activeRecorder = null;
      window.__seatronRecActive = false;
      micBtn.classList.remove("recording");
      topVoiceBtn.classList.remove("recording");
    };

    const startServerVoiceCapture = async () => {
      stopSpeaking();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStream = stream;
      window.__seatronRecActive = true;
      micBtn.classList.add("recording");
      topVoiceBtn.classList.add("recording");
      hud.hidden = false;
      hudStatus.textContent = "Listening for SEATRON Voice Command...";
      hudTranscript.textContent = "Speak now (auto-sends when you pause, or click Stop/mic to send immediately)...";

      const mimeType =
        ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((m) =>
          MediaRecorder.isTypeSupported(m)
        ) || "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      activeRecorder = recorder;
      const chunks = [];
      let heardSpeech = false;
      let lastLoudTs = performance.now();
      const startTs = performance.now();

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        const usedMime = recorder.mimeType || mimeType || "audio/webm";
        const hadVoice = heardSpeech;
        cleanupMediaCapture();
        if (!chunks.length) {
          if (!$("handsFreeLoopCheck")?.checked) hud.hidden = true;
          return;
        }

        const blob = new Blob(chunks, { type: usedMime });
        if (!hadVoice && blob.size < 1800) {
          hudStatus.textContent = "No speech detected.";
          hudTranscript.textContent = "Speak clearly into your microphone and try again.";
          return;
        }

        hud.hidden = false;
        hudStatus.textContent = "Understanding your voice command...";
        hudTranscript.textContent = "Transcribing audio...";
        try {
          const audioBase64 = await blobToBase64(blob);
          const resp = await fetch("/api/stt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64,
              mimeType: usedMime,
              apiKey: settings.geminiKey || "",
            }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || "Transcription failed");
          const transcript = (data.transcript || "").trim();
          if (!transcript) {
            hudStatus.textContent = "No speech detected.";
            hudTranscript.textContent = "Couldn't hear any words—try speaking closer to the mic.";
            setTimeout(() => {
              if (!window.__seatronRecActive && !$("handsFreeLoopCheck")?.checked) hud.hidden = true;
            }, 2500);
            return;
          }
          hudTranscript.textContent = `Heard: "${transcript}"`;
          executeVoiceCommand(transcript);
          setTimeout(() => {
            if (!window.__seatronRecActive && !$("handsFreeLoopCheck")?.checked) hud.hidden = true;
          }, 3000);
        } catch (err) {
          hudStatus.textContent = "Voice transcription error";
          hudTranscript.textContent = err.message;
        }
      };

      // Live volume monitor + silence auto-stop
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx();
          activeAudioCtx = actx;
          const src = actx.createMediaStreamSource(stream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const dataArr = new Uint8Array(analyser.fftSize);

          const tickVad = () => {
            if (!activeRecorder || activeRecorder.state !== "recording") return;
            analyser.getByteTimeDomainData(dataArr);
            let sumSq = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const v = (dataArr[i] - 128) / 128;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / dataArr.length);
            const now = performance.now();
            if (rms > 0.018) {
              heardSpeech = true;
              lastLoudTs = now;
              hudTranscript.textContent = "Voice detected — keep speaking, pause when done...";
            }
            if ((heardSpeech && now - lastLoudTs > 1350) || now - startTs > 10000) {
              try { activeRecorder.stop(); } catch (_) {}
              return;
            }
            vadRaf = requestAnimationFrame(tickVad);
          };
          vadRaf = requestAnimationFrame(tickVad);
        }
      } catch (_) {}

      recorder.start(200);
    };

    const startSpeechRecFallback = () => {
      if (!SpeechRec) {
        hud.hidden = false;
        hudStatus.textContent = "Voice recognition requires a Gemini key or Chrome/Edge mic access.";
        hudTranscript.textContent = "Add a Gemini API key in Settings or open http://127.0.0.1:8765 in Edge/Chrome.";
        return;
      }
      stopSpeaking();
      const rec = new SpeechRec();
      window.__seatronRec = rec;
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = false;

      let latestTranscript = "";
      let hadError = false;
      rec.onstart = () => {
        window.__seatronRecActive = true;
        micBtn.classList.add("recording");
        topVoiceBtn.classList.add("recording");
        hud.hidden = false;
        hudStatus.textContent = "Listening for SEATRON Voice Command...";
        hudTranscript.textContent = "Speak clearly now (e.g. 'Open Multiplex', 'New chat', or any question)...";
      };
      rec.onresult = (e) => {
        latestTranscript = Array.from(e.results).map((r) => r[0].transcript).join("").trim();
        $("chatInput").value = latestTranscript;
        hudTranscript.textContent = latestTranscript || "...";
      };
      rec.onerror = (e) => {
        hadError = true;
        hud.hidden = false;
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          hudStatus.textContent = "Microphone access blocked.";
          hudTranscript.textContent = "Allow microphone permission in your browser, then click SEATRON VOICE again.";
        } else if (e.error === "no-speech") {
          hudStatus.textContent = "No speech detected.";
          hudTranscript.textContent = "Tap the glowing blue voice button and speak closer to your microphone.";
        } else if (e.error === "network") {
          hudStatus.textContent = "Browser speech service unreachable (network error).";
          hudTranscript.textContent = "Add a Gemini API key in Settings so SEATRON transcribes voice directly without browser speech servers.";
        } else {
          hudStatus.textContent = `Voice error: ${e.error}`;
          hudTranscript.textContent = "Try clicking SEATRON VOICE again or check your microphone input.";
        }
      };
      rec.onend = () => {
        window.__seatronRecActive = false;
        micBtn.classList.remove("recording");
        topVoiceBtn.classList.remove("recording");
        if (latestTranscript) {
          $("chatInput").value = "";
          executeVoiceCommand(latestTranscript);
          setTimeout(() => {
            if (!window.__seatronRecActive && !$("handsFreeLoopCheck")?.checked) hud.hidden = true;
          }, 3000);
        } else if (!hadError && !$("handsFreeLoopCheck")?.checked) {
          hud.hidden = true;
        }
      };
      try {
        rec.start();
      } catch (err) {
        hud.hidden = false;
        hudStatus.textContent = "Could not start microphone.";
        hudTranscript.textContent = err.message || "Check browser microphone permissions.";
      }
    };

    const startListening = async () => {
      if (window.__seatronRecActive) return;
      const canUseServerStt =
        Boolean(navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") &&
        Boolean((settings.geminiKey || "").trim() || settings.hasServerGeminiKey);

      if (canUseServerStt) {
        try {
          await startServerVoiceCapture();
          return;
        } catch (err) {
          cleanupMediaCapture();
          if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
            hud.hidden = false;
            hudStatus.textContent = "Microphone permission denied.";
            hudTranscript.textContent = "Allow microphone access for http://127.0.0.1:8765 in your browser, then try again.";
            return;
          }
          // Fall back to browser SpeechRecognition if MediaRecorder fails
        }
      }
      startSpeechRecFallback();
    };
    window.__seatronStartListening = startListening;

    const toggleVoiceRecognition = () => {
      if (window.__seatronRecActive) {
        if (activeRecorder && activeRecorder.state === "recording") {
          activeRecorder.stop();
          return;
        }
        if (window.__seatronRec) {
          window.__seatronRec.stop();
          return;
        }
      }
      startListening();
    };

    micBtn.addEventListener("click", toggleVoiceRecognition);
    topVoiceBtn.addEventListener("click", () => {
      if ($("settingsModal")) $("settingsModal").hidden = true;
      toggleVoiceRecognition();
    });
    $("voiceHudStopBtn").addEventListener("click", () => {
      if (activeRecorder && activeRecorder.state === "recording") {
        activeRecorder.stop();
      } else if (window.__seatronRecActive && window.__seatronRec) {
        window.__seatronRec.stop();
      }
      hud.hidden = true;
    });
  }

  function syncSettingsModalFields() {
    $("settingProvider").value = settings.provider === "demo" ? "independent" : settings.provider;
    $("googleGroundingCheck").checked = settings.googleGrounding !== false;
    if ($("settingVoiceReplyCheck")) {
      $("settingVoiceReplyCheck").checked = settings.voiceReplyEnabled !== false;
    }
    $("elevenLabsVoiceIdInput").value = settings.elevenLabsVoiceId || "2gPFXx8pN3Avh27Dw5Ma";
    $("elevenLabsKeyInput").value = settings.elevenLabsKey || "";
    $("geminiKeyInput").value = settings.geminiKey || "";
    $("geminiModelInput").value = settings.geminiModel || "gemini-3.5-flash-lite";
    $("geminiImageModelInput").value = settings.geminiImageModel || "gemini-2.5-flash-image";
    $("geminiVeoModelInput").value = settings.geminiVeoModel || "veo-2.0-generate-001";
    $("groqKeyInput").value = settings.groqKey || "";
    $("groqModelInput").value = settings.groqModel || "openai/gpt-oss-120b";
    $("openaiKeyInput").value = settings.openaiKey || "";
    $("openaiModelInput").value = settings.openaiModel || "gpt-4o-mini";
    $("customBaseUrlInput").value = settings.customBaseUrl || "http://localhost:11434/v1";
    $("customModelInput").value = settings.customModel || "llama3.2";
    $("customKeyInput").value = settings.customKey || "";
    $("temperatureInput").value = settings.temperature ?? 0.7;
    $("tempValLabel").textContent = String(settings.temperature ?? 0.7);
    $("customSystemPromptInput").value = settings.customSystemPrompt || "";
    toggleProviderFields();
  }

  function toggleProviderFields() {
    const p = $("settingProvider").value;
    $("geminiFields").hidden = p !== "gemini";
    $("groqFields").hidden = p !== "groq";
    $("openaiFields").hidden = p !== "openai";
    $("customFields").hidden = p !== "custom";
  }

  function initStylishSelects() {
    const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    const allMenus = [];

    const closeAll = (except = null) => {
      allMenus.forEach(({ wrapper, menu }) => {
        if (wrapper !== except) {
          wrapper.classList.remove("open");
          menu.hidden = true;
        }
      });
    };

    document.querySelectorAll("select").forEach((selectEl) => {
      if (selectEl.dataset.enhanced === "1") return;
      selectEl.dataset.enhanced = "1";

      const wrapper = document.createElement("div");
      wrapper.className = "seatron-select";
      selectEl.parentNode.insertBefore(wrapper, selectEl);
      wrapper.appendChild(selectEl);
      selectEl.classList.add("native-select-hidden");

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "seatron-select-trigger";
      trigger.setAttribute("aria-haspopup", "listbox");
      trigger.setAttribute("aria-expanded", "false");
      trigger.innerHTML = `<span class="seatron-select-label"></span><svg class="seatron-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

      const menu = document.createElement("div");
      menu.className = "seatron-select-menu";
      menu.setAttribute("role", "listbox");
      menu.hidden = true;
      document.body.appendChild(menu);

      wrapper.appendChild(trigger);
      allMenus.push({ wrapper, menu, trigger });

      const syncUI = () => {
        const curVal = valueDesc.get.call(selectEl);
        const selOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
        trigger.querySelector(".seatron-select-label").textContent = selOpt ? selOpt.textContent : "";
        menu.innerHTML = "";
        Array.from(selectEl.options).forEach((opt) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = "seatron-select-option" + (opt.value === curVal ? " selected" : "");
          item.setAttribute("role", "option");
          item.setAttribute("aria-selected", String(opt.value === curVal));
          item.innerHTML = `<span></span>${opt.value === curVal ? '<span class="seatron-select-check">✓</span>' : ""}`;
          item.querySelector("span").textContent = opt.textContent;
          item.addEventListener("click", (e) => {
            e.stopPropagation();
            valueDesc.set.call(selectEl, opt.value);
            syncUI();
            closeAll();
            trigger.setAttribute("aria-expanded", "false");
            selectEl.dispatchEvent(new Event("change", { bubbles: true }));
          });
          menu.appendChild(item);
        });
      };

      Object.defineProperty(selectEl, "value", {
        configurable: true,
        get() {
          return valueDesc.get.call(selectEl);
        },
        set(v) {
          valueDesc.set.call(selectEl, v);
          syncUI();
        },
      });

      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = menu.hidden;
        closeAll(wrapper);
        if (!willOpen) {
          wrapper.classList.remove("open");
          menu.hidden = true;
          trigger.setAttribute("aria-expanded", "false");
          return;
        }
        syncUI();
        const rect = trigger.getBoundingClientRect();
        menu.style.minWidth = `${Math.max(rect.width, 200)}px`;
        menu.style.maxWidth = `${Math.min(window.innerWidth - 24, Math.max(rect.width, 340))}px`;
        menu.hidden = false;
        const menuH = Math.min(270, menu.scrollHeight || 220);
        const openUp = rect.bottom + menuH + 12 > window.innerHeight && rect.top > menuH + 12;
        menu.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - Math.max(rect.width, 220) - 12))}px`;
        menu.style.top = openUp ? `${rect.top - menuH - 6}px` : `${rect.bottom + 6}px`;
        wrapper.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
      });

      syncUI();
    });

    document.addEventListener("click", () => closeAll());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAll();
    });
    window.addEventListener("resize", () => closeAll());
  }

  async function init() {
    // Theme
    const savedTheme = localStorage.getItem(STORAGE_THEME) || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    $("themeToggleBtn").textContent = savedTheme === "dark" ? "🌙" : "☀️";

    // Sync server config if present
    try {
      const res = await fetch("/api/config");
      if (res.ok) {
        const srv = await res.json();
        settings.hasServerGeminiKey = srv.hasGeminiKey;
        settings.hasServerGroqKey = srv.hasGroqKey;
        settings.hasServerOpenaiKey = srv.hasOpenaiKey;
        settings.hasServerElevenLabsKey = srv.hasElevenLabsKey;
        if (settings.provider === "independent" && ((srv.provider === "gemini" && srv.hasGeminiKey) || (srv.provider === "groq" && srv.hasGroqKey))) {
          settings.provider = srv.provider;
        }
        if (!settings.elevenLabsVoiceId && srv.elevenLabsVoiceId) {
          settings.elevenLabsVoiceId = srv.elevenLabsVoiceId;
        }
      }
    } catch (_) {}

    initStylishSelects();
    updateProviderUI();
    renderChatHistory();
    renderMessages();
    loadScriptIntoStudio(currentScript);
    requestAnimationFrame(studioLoop);
    initVoiceSphere();
    initVoiceInput();

    // Sidebar & Navigation
    const toggleSidebar = () => {
      const collapsed = $("sidebar").classList.toggle("collapsed");
      document.querySelector(".app-shell")?.classList.toggle("sidebar-is-collapsed", collapsed);
    };
    $("newChatBtn").addEventListener("click", () => createNewChat(true));
    $("closeSidebarBtn").addEventListener("click", toggleSidebar);
    $("openSidebarBtn").addEventListener("click", toggleSidebar);

    document.querySelectorAll(".mode-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    $("themeToggleBtn").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", cur);
      localStorage.setItem(STORAGE_THEME, cur);
      $("themeToggleBtn").textContent = cur === "dark" ? "🌙" : "☀️";
    });

    // Starter prompts
    document.querySelectorAll(".starter-card").forEach((card) => {
      card.addEventListener("click", () => sendMessage(card.dataset.prompt));
    });

    // Composer chips
    document.querySelectorAll(".composer-tools-row .chip-btn").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".composer-tools-row .chip-btn").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        activeMode = chip.dataset.action;
        if (activeMode === "code") $("personaSelect").value = "coder";
        if (activeMode === "video") $("personaSelect").value = "director";
      });
    });

    // Chat input
    const chatInput = $("chatInput");
    chatInput.addEventListener("input", () => {
      chatInput.style.height = "auto";
      chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + "px";
    });
    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    $("sendBtn").addEventListener("click", () => sendMessage());

    // Attachments & drag-drop
    $("attachBtn").addEventListener("click", () => $("fileInput").click());
    $("fileInput").addEventListener("change", (e) => {
      handleFiles(e.target.files);
      e.target.value = "";
    });
    const dropZone = $("composerDropZone");
    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.classList.add("dragover");
    });
    dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.classList.remove("dragover");
      if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
    });

    // Video Studio controls
    $("videoAspectSelect").addEventListener("change", (e) => applyAspectRatio(e.target.value));
    $("videoPlayPauseBtn").addEventListener("click", () => {
      videoPlaying = !videoPlaying;
      $("videoPlayPauseBtn").textContent = videoPlaying ? "⏸ Pause" : "▶ Play";
    });
    $("videoScrubber").addEventListener("input", (e) => {
      videoPlaying = false;
      $("videoPlayPauseBtn").textContent = "▶ Play";
      const dur = currentScript?.duration || 10;
      videoTime = (Number(e.target.value) / 1000) * dur;
    });

    document.querySelectorAll(".preset-video-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("videoPromptInput").value = btn.dataset.preset;
        $("generate3DVideoBtn").click();
      });
    });

    $("generate3DVideoBtn").addEventListener("click", async () => {
      const prompt = $("videoPromptInput").value.trim() || "Futuristic 3D Neon Showcase";
      const style = $("videoStyleSelect").value;
      const duration = Number($("videoDurationInput").value) || 10;
      $("videoOverlayStatus").textContent = "Directing 3D scenes...";
      try {
        const script = await generateAISceneScript(prompt, style, duration);
        loadScriptIntoStudio(script);
      } finally {
        $("videoOverlayStatus").textContent = "";
      }
    });

    $("applySimpleBuilderBtn").addEventListener("click", () => {
      const style = $("videoStyleSelect").value || "seatron";
      const dur = Math.max(4, Math.min(30, Number($("videoDurationInput").value) || 10));
      const base = window.NovaVideoEngine.generateScriptFromPrompt($("simpleTitleInput").value || "MULTIPLEX", style, dur);
      const half = Number((dur / 2).toFixed(1));
      const titleText = ($("simpleTitleInput").value || "MULTIPLEX").trim().toUpperCase();
      const cap1 = ($("scene1CaptionInput").value || titleText).trim().toUpperCase();
      const cap2 = ($("scene2CaptionInput").value || "FINALE").trim().toUpperCase();
      const vis1 = $("scene1VisualSelect").value;
      const vis2 = $("scene2VisualSelect").value;

      loadScriptIntoStudio({
        title: titleText,
        style,
        duration: dur,
        palette: base.palette,
        scenes: [
          {
            name: "Part 1",
            duration: half,
            caption: cap1,
            subcaption: "MULTIPLEX 3D Studio",
            camera: { orbitSpeed: 0.55, zoom: 1.05, tilt: 0.28 },
            objects: objectsForVisualKey(vis1, base.palette),
          },
          {
            name: "Part 2",
            duration: dur - half,
            caption: cap2,
            subcaption: titleText,
            camera: { orbitSpeed: -0.65, zoom: 1.15, tilt: 0.3 },
            objects: objectsForVisualKey(vis2, base.palette),
          },
        ],
      });
    });

    $("exportWebmBtn").addEventListener("click", async () => {
      const btn = $("exportWebmBtn");
      btn.disabled = true;
      videoPlaying = false;
      const withAudio = $("videoAudioToggle").value === "on";
      try {
        const blob = await window.NovaVideoEngine.exportWebm($("videoCanvas"), currentScript, withAudio, (p) => {
          $("videoOverlayStatus").textContent = `Recording video... ${Math.round(p * 100)}%`;
        });
        triggerDownload(blob, "seatron-3d-animated-video.webm");
      } catch (err) {
        alert(err.message);
      } finally {
        btn.disabled = false;
        $("videoOverlayStatus").textContent = "";
        videoPlaying = true;
      }
    });

    $("generateVeoVideoBtn").addEventListener("click", async () => {
      const prompt = $("videoPromptInput").value.trim();
      if (!prompt) return alert("Enter a video prompt first.");
      if (!settings.geminiKey && !settings.hasServerGeminiKey) {
        return alert("Cloud Veo requires a Google Gemini API key with Veo access. Add it in Settings.");
      }
      const btn = $("generateVeoVideoBtn");
      btn.disabled = true;
      $("videoOverlayStatus").textContent = "Submitting to Gemini Veo...";
      try {
        const startRes = await fetch("/api/video/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            apiKey: settings.geminiKey,
            model: settings.geminiVeoModel || "veo-2.0-generate-001",
            prompt,
            aspectRatio: $("videoAspectSelect").value,
          }),
        });
        const startData = await startRes.json();
        if (!startRes.ok) throw new Error(startData.error || "Veo start failed");

        const opName = startData.operationName;
        for (let attempt = 0; attempt < 45; attempt++) {
          $("videoOverlayStatus").textContent = `Generating Cloud AI Video (${attempt * 4}s)...`;
          await new Promise((r) => setTimeout(r, 4000));
          const stRes = await fetch("/api/video/status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ apiKey: settings.geminiKey, operationName: opName }),
          });
          const st = await stRes.json();
          if (!stRes.ok) throw new Error(st.error || "Status check failed");
          if (st.done) {
            if (st.error) throw new Error(st.error.message || "Veo failed");
            if (!st.videoUri) throw new Error("Veo completed without a video URI");
            const player = $("veoVideoPlayer");
            player.src = `/api/video/download?uri=${encodeURIComponent(st.videoUri)}&key=${encodeURIComponent(settings.geminiKey || "")}`;
            player.hidden = false;
            $("videoCanvas").hidden = true;
            player.play();
            $("videoOverlayStatus").textContent = "";
            return;
          }
        }
        throw new Error("Veo generation timed out.");
      } catch (err) {
        alert("Veo Cloud Video Error: " + err.message);
        $("videoOverlayStatus").textContent = "";
      } finally {
        btn.disabled = false;
      }
    });

    // Image Creator Page
    $("generateImagePageBtn").addEventListener("click", async () => {
      const prompt = $("imageCreatorPrompt").value.trim();
      if (!prompt) return;
      const btn = $("generateImagePageBtn");
      btn.disabled = true;
      btn.textContent = "Generating...";
      try {
        const dataUrl = await generateImage(prompt);
        const card = document.createElement("div");
        card.className = "gallery-card";
        card.innerHTML = `<img src="${dataUrl}" alt="Generated image" /><div class="caption"></div><a class="btn-secondary btn-xs" href="${dataUrl}" download="seatron-art.png">⬇ Download PNG</a>`;
        card.querySelector(".caption").textContent = prompt;
        $("imageGallery").prepend(card);
      } catch (err) {
        alert(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Generate Image";
      }
    });

    // Preview Modal
    $("closePreviewModalBtn").addEventListener("click", () => {
      $("previewModal").hidden = true;
      $("livePreviewFrame").srcdoc = "";
    });

    // Settings Modal
    const openSettings = () => {
      syncSettingsModalFields();
      $("settingsModal").hidden = false;
    };
    $("openSettingsBtn").addEventListener("click", openSettings);
    $("topSettingsBtn").addEventListener("click", openSettings);
    if ($("quickConnectBrainBtn")) {
      $("quickConnectBrainBtn").addEventListener("click", () => {
        syncSettingsModalFields();
        if ($("settingProvider").value === "independent") {
          $("settingProvider").value = "gemini";
          toggleProviderFields();
        }
        $("settingsModal").hidden = false;
      });
    }
    $("closeSettingsBtn").addEventListener("click", () => ($("settingsModal").hidden = true));
    $("cancelSettingsBtn").addEventListener("click", () => ($("settingsModal").hidden = true));
    $("settingProvider").addEventListener("change", toggleProviderFields);
    $("temperatureInput").addEventListener("input", (e) => {
      $("tempValLabel").textContent = e.target.value;
    });

    $("saveSettingsBtn").addEventListener("click", async () => {
      settings.provider = $("settingProvider").value;
      settings.googleGrounding = $("googleGroundingCheck").checked;
      if ($("settingVoiceReplyCheck")) {
        settings.voiceReplyEnabled = $("settingVoiceReplyCheck").checked;
        if (!settings.voiceReplyEnabled) stopSpeaking();
      }
      settings.elevenLabsVoiceId = $("elevenLabsVoiceIdInput").value.trim() || "2gPFXx8pN3Avh27Dw5Ma";
      settings.elevenLabsKey = $("elevenLabsKeyInput").value.trim();
      settings.geminiKey = $("geminiKeyInput").value.trim();
      settings.geminiModel = $("geminiModelInput").value.trim() || "gemini-3.5-flash-lite";
      settings.geminiImageModel = $("geminiImageModelInput").value.trim() || "gemini-2.5-flash-image";
      settings.geminiVeoModel = $("geminiVeoModelInput").value.trim() || "veo-2.0-generate-001";
      settings.groqKey = $("groqKeyInput").value.trim();
      settings.groqModel = $("groqModelInput").value.trim() || "openai/gpt-oss-120b";
      settings.openaiKey = $("openaiKeyInput").value.trim();
      settings.openaiModel = $("openaiModelInput").value.trim() || "gpt-4o-mini";
      settings.customBaseUrl = $("customBaseUrlInput").value.trim() || "http://localhost:11434/v1";
      settings.customModel = $("customModelInput").value.trim() || "llama3.2";
      settings.customKey = $("customKeyInput").value.trim();
      settings.temperature = Number($("temperatureInput").value);
      settings.customSystemPrompt = $("customSystemPromptInput").value;
      saveSettingsLocal();

      if ($("saveServerConfigCheck").checked) {
        try {
          await fetch("/api/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(settings),
          });
        } catch (_) {}
      }

      initStylishSelects();
      updateProviderUI();
      $("settingsModal").hidden = true;
    });

    // Share / Multi-Computer Modal
    if ($("shareAccessBtn")) {
      $("shareAccessBtn").addEventListener("click", async () => {
        $("shareModal").hidden = false;
        try {
          const res = await fetch("/api/network-info");
          const info = await res.json();
          $("lanShareUrlInput").value = (info.lanUrls && info.lanUrls[0]) || info.localUrl || window.location.origin;
        } catch (_) {
          $("lanShareUrlInput").value = window.location.origin;
        }
      });
    }
    if ($("closeShareModalBtn")) {
      $("closeShareModalBtn").addEventListener("click", () => ($("shareModal").hidden = true));
    }
    if ($("doneShareModalBtn")) {
      $("doneShareModalBtn").addEventListener("click", () => ($("shareModal").hidden = true));
    }
    if ($("copyLanUrlBtn")) {
      $("copyLanUrlBtn").addEventListener("click", () => {
        navigator.clipboard?.writeText($("lanShareUrlInput").value || "");
        $("copyLanUrlBtn").textContent = "Copied!";
        setTimeout(() => ($("copyLanUrlBtn").textContent = "Copy"), 1300);
      });
    }

    // Progressive Web App (Installable App & Service Worker)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    let deferredInstallPrompt = null;
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if ($("installAppBtn")) $("installAppBtn").hidden = false;
    });
    if ($("installAppBtn")) {
      $("installAppBtn").addEventListener("click", async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        $("installAppBtn").hidden = true;
      });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
