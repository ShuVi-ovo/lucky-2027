(() => {
  'use strict';

  // ==================== CONFIG & TARGET TIME ====================
  // Strict Beijing Time: 2027-01-01 00:00:00 UTC+8
  const TARGET_TS = Date.parse('2027-01-01T00:00:00+08:00');
  const params = new URLSearchParams(window.location.search);
  const isPreviewParam = params.get('preview') === '1';

  let forcedCountdownInPreview = false;
  let unlocked = false;
  let currentStep = 1;
  let luckValue = 0;
  let fireworkClicks = 3;

  // ==================== WEB AUDIO SYNTH SFX ====================
  let audioCtx = null;
  let soundEnabled = true;

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, dur = 0.12, type = 'sine', vol = 0.12, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  const SFX = {
    pop() {
      playTone(540, 0.08, 'triangle', 0.14);
      playTone(760, 0.09, 'sine', 0.1, 0.04);
    },
    sparkle() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.14, 'triangle', 0.1, idx * 0.055);
      });
    },
    coin() {
      playTone(987.77, 0.08, 'sine', 0.13, 0);
      playTone(1318.5, 0.18, 'sine', 0.13, 0.07);
    },
    firework() {
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;
      const bufSize = ctx.sampleRate * 0.14;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      playTone(660 + Math.random() * 340, 0.12, 'sine', 0.07, 0.02);
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
        playTone(f, 0.2, 'triangle', 0.12, idx * 0.07);
      });
    },
    bonk() {
      playTone(260, 0.1, 'square', 0.06, 0);
      playTone(200, 0.14, 'square', 0.06, 0.08);
    }
  };

  // ==================== FIREWORKS & COIN PARTICLES CANVAS ====================
  const fxCanvas = document.getElementById('fx-canvas');
  const fxCtx = fxCanvas.getContext('2d');
  let particles = [];

  function resizeFx() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = window.innerWidth * dpr;
    fxCanvas.height = window.innerHeight * dpr;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeFx();
  window.addEventListener('resize', resizeFx);

  const COLORS = ['#FF7B6B', '#F4B740', '#6EC1EE', '#65D19C', '#FF9EC4', '#B992FF'];

  function spawnFirework(x, y, count = 26) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 2.2 + Math.random() * 4.2;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        size: 3 + Math.random() * 3.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        alpha: 1,
        decay: 0.016 + Math.random() * 0.014,
        shape: Math.random() > 0.65 ? 'star' : 'dot'
      });
    }
  }

  function spawnCoins(x, y, count = 18) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: x + (Math.random() - 0.5) * 80,
        y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 5,
        vy: -3 - Math.random() * 4.5,
        size: 16,
        alpha: 1,
        decay: 0.014,
        shape: 'coin'
      });
    }
  }

  function tickFx() {
    fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.shape === 'coin' ? 0.2 : 0.08;
      p.vx *= 0.985;
      p.alpha -= p.decay;
      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }
      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, p.alpha);
      if (p.shape === 'coin') {
        fxCtx.font = '18px sans-serif';
        fxCtx.fillText('🪙', p.x, p.y);
      } else if (p.shape === 'star') {
        fxCtx.fillStyle = p.color;
        fxCtx.translate(p.x, p.y);
        fxCtx.rotate(p.alpha * 5);
        fxCtx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size);
      } else {
        fxCtx.fillStyle = p.color;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }
    requestAnimationFrame(tickFx);
  }
  tickFx();

  function showFloatText(text, x, y) {
    const el = document.createElement('div');
    el.className = 'float-pop';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 960);
  }

  // ==================== DATA: 6 BLESSING BUFFS ====================
  const BUFFS = [
    {
      id: 'cet6',
      role: '薛老师专属',
      name: '六级稳过 Buff',
      desc: '听力全听懂、阅读秒定位、翻译文思泉涌，550+ 稳稳拿下！',
      img: 'assets/e7_laugh_cat.jpg',
      isSticker: true,
      sfx: 'sparkle',
      popText: '六级 550+ 稳过！'
    },
    {
      id: 'jiaozi',
      role: '薛老师专属',
      name: '教资一次上岸',
      desc: '笔试高分飘过、面试从容发光，证书直接揣兜里！',
      img: 'assets/e4_samoyed.gif',
      isSticker: true,
      sfx: 'sparkle',
      popText: '教资一次上岸！'
    },
    {
      id: 'rich',
      role: '薛老板专属',
      name: '能赚很多钱',
      desc: '2027 财神爷追着跑！钱包鼓鼓暴富自由，记得带带刘小弟～',
      img: 'assets/e9_want_dog.gif',
      isSticker: true,
      sfx: 'coin',
      coins: true,
      popText: '💰 薛老板暴富 +9999！'
    },
    {
      id: 'food',
      role: '薛老大专属',
      name: '吃喝快乐不长胖',
      desc: '想吃的统统炫完，热量全算空气，顿顿干饭超开心！',
      img: 'assets/e3_pink_pig.gif',
      isSticker: true,
      sfx: 'pop',
      popText: '🍔 干饭零卡路里！'
    },
    {
      id: 'goose',
      role: '薛老大专属',
      name: '鹅鸭杀把把爽起',
      desc: '拿好人把把盘飞狼，拿鸭子刀刀丝滑，拒绝首刀爽到飞起！',
      img: 'assets/e14_panda_pig.gif',
      isSticker: true,
      sfx: 'sparkle',
      popText: '🪿 鹅鸭杀把把 MVP！'
    },
    {
      id: 'sleep',
      role: '2027 养生令',
      name: '少熬夜少喝奶茶',
      desc: '争取早点钻被窝～奶茶少喝亿点点（偶尔奖励一杯还是可以的）',
      img: 'assets/e6_panda_sleep.gif',
      isSticker: true,
      extraPhotos: [
        { src: 'assets/p5_heytea_peace.jpg', cap: '2026 · 喜茶比耶纪念' },
        { src: 'assets/p7_milktea_cup.jpg', cap: '2026 · 米糯糯牛乳茶纪念' }
      ],
      sfx: 'pop',
      popText: '🌙 乖乖早睡 + 少喝奶茶！'
    }
  ];

  const unlockedBuffs = new Set();

  // ==================== DATA: 2027 FORTUNE STICKS ====================
  const FORTUNES = [
    {
      grade: '上上签 · 全面开花',
      title: '薛老师上岸 · 薛老板发财',
      line1: '六级教资一路绿灯，笔尖生花稳拿证；',
      line2: '钱包鼓鼓喜事连连，鹅鸭杀把把爽翻天！',
      luckyWord: '暴富上岸',
      photo: 'assets/p12_seaside_back.jpg'
    },
    {
      grade: '大吉签 · 考神附体',
      title: '逢考必过 · 蒙的都对',
      line1: '六级听力如听母语，教资试讲气场全开；',
      line2: '所有努力都有回响，2027 轻松拿捏全场！',
      luckyWord: '一把过关',
      photo: 'assets/p10_ginkgo.jpg'
    },
    {
      grade: '暴富签 · 财源滚滚',
      title: '薛老板日进斗金',
      line1: '好运自动来敲门，小钱大钱统统进账；',
      line2: '吃喝自由不长胖，每天醒来都是好心情！',
      luckyWord: '财神偏爱',
      photo: 'assets/p11_maple_sky.jpg'
    },
    {
      grade: '爽起签 · 快乐拉满',
      title: '鹅鸭杀战神 · 欧气爆棚',
      line1: '开局必拿好身份，发言带飞全场赢麻；',
      line2: '早睡少喝奶茶后，皮肤更好精神更足！',
      luckyWord: '把把爽起',
      photo: 'assets/p12_seaside_back.jpg'
    },
    {
      grade: '特等签 · 万事胜意',
      title: '2027 锦鲤本鲤',
      line1: '烦心事自动退散，好消息排着队上门；',
      line2: '新的一年顺风顺水，天天开心笑口常开！',
      luckyWord: '顺遂无忧',
      photo: 'assets/p10_ginkgo.jpg'
    }
  ];

  // ==================== DOM REFS ====================
  const viewCountdown = document.getElementById('view-countdown');
  const viewMain = document.getElementById('view-main');
  const previewBar = document.getElementById('preview-bar');
  const btnToggleMode = document.getElementById('btn-toggle-mode');
  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');

  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMins = document.getElementById('cd-mins');
  const cdSecs = document.getElementById('cd-secs');
  const luckCountEl = document.getElementById('luck-count');
  const mascotBubble = document.getElementById('mascot-bubble');

  const peekModal = document.getElementById('peek-modal');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');

  // ==================== SOUND TOGGLE ====================
  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
    if (soundEnabled) SFX.pop();
  });

  // ==================== VIEW SWITCHING & CLOCK ====================
  if (isPreviewParam) {
    previewBar.classList.remove('hidden');
    btnToggleMode.addEventListener('click', () => {
      forcedCountdownInPreview = !forcedCountdownInPreview;
      btnToggleMode.textContent = forcedCountdownInPreview ? '切到零点正片' : '切到倒计时';
      SFX.pop();
      syncViewByTime();
    });
  }

  function isMidnightReached() {
    if (isPreviewParam) return !forcedCountdownInPreview;
    return Date.now() >= TARGET_TS;
  }

  function launchWelcomeFireworks() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    setTimeout(() => { spawnFirework(w * 0.25, h * 0.28, 30); SFX.firework(); }, 120);
    setTimeout(() => { spawnFirework(w * 0.75, h * 0.24, 32); SFX.firework(); }, 460);
    setTimeout(() => { spawnFirework(w * 0.5, h * 0.2, 36); spawnCoins(w * 0.5, h * 0.26, 12); SFX.fanfare(); }, 820);
  }

  function syncViewByTime() {
    const reached = isMidnightReached();
    if (reached) {
      viewCountdown.classList.add('hidden');
      viewMain.classList.remove('hidden');
      if (!unlocked) {
        unlocked = true;
        launchWelcomeFireworks();
      }
    } else {
      viewMain.classList.add('hidden');
      viewCountdown.classList.remove('hidden');
    }
  }

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  function tickCountdown() {
    const diff = TARGET_TS - Date.now();
    if (diff <= 0) {
      cdDays.textContent = '00';
      cdHours.textContent = '00';
      cdMins.textContent = '00';
      cdSecs.textContent = '00';
      if (!isPreviewParam && !unlocked) {
        syncViewByTime();
      }
      return;
    }
    const sec = Math.floor(diff / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    cdDays.textContent = pad2(d);
    cdHours.textContent = pad2(h);
    cdMins.textContent = pad2(m);
    cdSecs.textContent = pad2(s);
  }

  // Pre-midnight mascot tap
  const MASCOT_LINES = [
    '好运 +1！六级 550+ 预定！',
    '教资一把过能量蓄力中 ✨',
    '薛老板 2027 暴富值飙升！',
    '鹅鸭杀把把拿好身份！',
    '少熬夜少喝奶茶 buff 充电中 🌙',
    '快到零点啦，敬请期待 🎆'
  ];

  document.getElementById('countdown-mascot').addEventListener('click', (e) => {
    luckValue++;
    luckCountEl.textContent = luckValue;
    mascotBubble.textContent = MASCOT_LINES[luckValue % MASCOT_LINES.length];
    SFX.pop();
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 3;
    spawnFirework(cx, cy, 18);
    showFloatText(`✨ 好运 +1`, cx, cy);
  });

  // Prank Peek Modal
  document.getElementById('btn-peek').addEventListener('click', () => {
    SFX.bonk();
    peekModal.classList.remove('hidden');
  });
  document.getElementById('btn-close-peek').addEventListener('click', () => {
    SFX.pop();
    peekModal.classList.add('hidden');
  });
  peekModal.addEventListener('click', (e) => {
    if (e.target === peekModal) peekModal.classList.add('hidden');
  });

  // Tap anywhere to fire mini fireworks in countdown or step 1
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a, .buff-card, .mascot-stage, .scratch-box, .shaker-wrap, .modal-card, .lightbox-card, .polaroid-mini, .evidence-thumb')) {
      return;
    }
    if (!viewCountdown.classList.contains('hidden')) {
      spawnFirework(e.clientX, e.clientY, 18);
      SFX.firework();
    } else if (!viewMain.classList.contains('hidden') && currentStep === 1) {
      fireworkClicks++;
      document.getElementById('fw-count').textContent = fireworkClicks;
      spawnFirework(e.clientX, e.clientY, 26);
      if (fireworkClicks % 3 === 0) spawnCoins(e.clientX, e.clientY, 8);
      SFX.firework();
    }
  });

  // ==================== STEP NAVIGATION ====================
  function goStep(step) {
    currentStep = step;
    document.querySelectorAll('.step-panel').forEach((p, idx) => {
      p.classList.toggle('active', idx + 1 === step);
    });
    document.querySelectorAll('.step-dot').forEach((d) => {
      const s = Number(d.dataset.step);
      d.classList.toggle('active', s === step);
      d.classList.toggle('done', s < step);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (step === 3) {
      requestAnimationFrame(initScratchCards);
    }
  }

  document.querySelectorAll('.step-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      SFX.pop();
      goStep(Number(btn.dataset.step));
    });
  });

  document.getElementById('btn-to-step2').addEventListener('click', () => {
    SFX.sparkle();
    goStep(2);
  });
  document.getElementById('btn-to-step3').addEventListener('click', () => {
    SFX.sparkle();
    goStep(3);
  });
  document.getElementById('btn-to-step4').addEventListener('click', () => {
    SFX.sparkle();
    goStep(4);
  });
  document.getElementById('btn-replay-fw').addEventListener('click', () => {
    goStep(1);
    launchWelcomeFireworks();
  });

  // ==================== STEP 2: BUFF STATION ====================
  const buffGrid = document.getElementById('buff-grid');
  const buffBarFill = document.getElementById('buff-bar-fill');
  const buffProgressText = document.getElementById('buff-progress-text');

  function renderBuffs() {
    buffGrid.innerHTML = '';
    BUFFS.forEach((b) => {
      const card = document.createElement('div');
      card.className = 'buff-card';
      card.dataset.id = b.id;

      let extraHtml = '';
      if (b.extraPhotos) {
        extraHtml = `<div class="buff-extra-photos">${b.extraPhotos.map(
          (p) => `<img src="${p.src}" alt="${p.cap}" data-lightbox="${p.src}" data-caption="${p.cap}" />`
        ).join('')}</div>`;
      }

      card.innerHTML = `
        <span class="buff-stamp">已装满</span>
        <span class="buff-role">${b.role}</span>
        <div class="buff-media ${b.isSticker ? 'sticker-fit' : ''}">
          <img src="${b.img}" alt="${b.name}" />
          <div class="buff-lock-mask">
            <span>🎁</span>
            <small>点我拆 Buff</small>
          </div>
        </div>
        <h3 class="buff-name">${b.name}</h3>
        <p class="buff-desc">${b.desc}</p>
        ${extraHtml}
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-lightbox]')) return;
        activateBuff(b, card);
      });
      buffGrid.appendChild(card);
    });
  }

  function activateBuff(b, cardEl, silent = false) {
    const firstTime = !unlockedBuffs.has(b.id);
    unlockedBuffs.add(b.id);
    cardEl.classList.add('unlocked');
    cardEl.classList.remove('pop');
    void cardEl.offsetWidth;
    cardEl.classList.add('pop');

    if (!silent) {
      if (b.sfx === 'coin') SFX.coin();
      else if (b.sfx === 'sparkle') SFX.sparkle();
      else SFX.pop();

      const rect = cardEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (b.coins) spawnCoins(cx, cy, 16);
      else spawnFirework(cx, cy, 14);
      showFloatText(b.popText, cx, rect.top + 12);
    }

    const count = unlockedBuffs.size;
    buffBarFill.style.width = `${(count / BUFFS.length) * 100}%`;
    buffProgressText.textContent = count === BUFFS.length ? '🎉 6 / 6 全部装满！' : `已装配 ${count} / ${BUFFS.length}`;
    if (firstTime && count === BUFFS.length && !silent) {
      setTimeout(() => {
        spawnFirework(window.innerWidth * 0.5, window.innerHeight * 0.3, 32);
        SFX.fanfare();
      }, 260);
    }
  }

  document.getElementById('btn-buff-all').addEventListener('click', () => {
    const cards = buffGrid.querySelectorAll('.buff-card');
    cards.forEach((card, i) => {
      setTimeout(() => {
        activateBuff(BUFFS[i], card, i < cards.length - 1);
      }, i * 90);
    });
    SFX.fanfare();
  });

  renderBuffs();

  // ==================== STEP 3: SCRATCH-OFF CARDS ====================
  let scratchInitialized = false;
  const scratchCanvases = [];

  function initScratchCards() {
    if (scratchInitialized) return;
    scratchInitialized = true;

    document.querySelectorAll('.scratch-box').forEach((box, idx) => {
      const canvas = box.querySelector('.scratch-canvas');
      const rect = box.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = Math.max(168, Math.round(rect.height));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');

      // Draw cute silver-gold foil cover
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#E8DFD5');
      grad.addColorStop(0.5, '#F5EFE6');
      grad.addColorStop(1, '#DFD3C5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle diagonal stripes
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 8;
      for (let x = -h; x < w + h; x += 26) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h, h);
        ctx.stroke();
      }

      ctx.fillStyle = '#8B7665';
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✨ 用手指涂抹刮开彩蛋 ✨', w / 2, h / 2 - 8);
      ctx.font = '12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`第 ${idx + 1} / 3 张`, w / 2, h / 2 + 16);

      let drawing = false;
      let cleared = false;
      let strokeCount = 0;

      function scratchAt(clientX, clientY) {
        if (cleared) return;
        const r = canvas.getBoundingClientRect();
        const x = ((clientX - r.left) / r.width) * canvas.width;
        const y = ((clientY - r.top) / r.height) * canvas.height;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(x, y, 26, 0, Math.PI * 2);
        ctx.fill();
        strokeCount++;
        if (strokeCount % 10 === 0) checkProgress();
      }

      function checkProgress() {
        if (cleared) return;
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let transparent = 0;
        const step = 16; // sample every 4th pixel for speed
        const total = Math.floor(pixels.length / (4 * step));
        for (let i = 3; i < pixels.length; i += 4 * step) {
          if (pixels[i] < 128) transparent++;
        }
        if (transparent / total > 0.36) {
          cleared = true;
          canvas.classList.add('cleared');
          SFX.sparkle();
          const r = box.getBoundingClientRect();
          spawnFirework(r.left + r.width / 2, r.top + r.height / 2, 18);
        }
      }

      canvas.addEventListener('pointerdown', (e) => {
        drawing = true;
        canvas.setPointerCapture(e.pointerId);
        scratchAt(e.clientX, e.clientY);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!drawing) return;
        scratchAt(e.clientX, e.clientY);
      });
      const stopDraw = () => {
        if (drawing) {
          drawing = false;
          checkProgress();
        }
      };
      canvas.addEventListener('pointerup', stopDraw);
      canvas.addEventListener('pointercancel', stopDraw);

      scratchCanvases.push(canvas);
    });
  }

  document.getElementById('btn-scratch-all').addEventListener('click', () => {
    initScratchCards();
    scratchCanvases.forEach((c) => c.classList.add('cleared'));
    SFX.fanfare();
    spawnFirework(window.innerWidth * 0.5, window.innerHeight * 0.4, 28);
  });

  // ==================== LIGHTBOX ====================
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-lightbox]');
    if (!trigger) return;
    lightboxImg.src = trigger.dataset.lightbox;
    lightboxCaption.textContent = trigger.dataset.caption || '';
    lightbox.classList.remove('hidden');
    SFX.pop();
  });

  document.getElementById('btn-close-lightbox').addEventListener('click', () => {
    lightbox.classList.add('hidden');
  });
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) lightbox.classList.add('hidden');
  });

  // ==================== STEP 4: FORTUNE DRAW & PASS CANVAS ====================
  const shakerCup = document.getElementById('shaker-cup');
  const btnDraw = document.getElementById('btn-draw-fortune');
  const btnRedraw = document.getElementById('btn-redraw');
  const passResult = document.getElementById('pass-result');
  const fortuneBanner = document.getElementById('fortune-banner');
  const passImg = document.getElementById('pass-img');
  const btnDownload = document.getElementById('btn-download-pass');

  let lastFortuneIdx = -1;
  let drawingFortune = false;

  function loadImg(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function generatePassImage(fortune) {
    const W = 750;
    const H = 1140;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // Cream notebook background
    ctx.fillStyle = '#FFF8EE';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#F0DEC6';
    for (let x = 18; x < W; x += 26) {
      for (let y = 18; y < H; y += 26) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Outer white ticket card
    roundRect(ctx, 34, 38, W - 68, H - 76, 36);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#F0D9BD';
    ctx.stroke();

    // Top festive header band
    roundRect(ctx, 56, 60, W - 112, 140, 26);
    const hGrad = ctx.createLinearGradient(56, 60, W - 56, 200);
    hGrad.addColorStop(0, '#FF8D78');
    hGrad.addColorStop(1, '#F15B5B');
    ctx.fillStyle = hGrad;
    ctx.fill();

    ctx.fillStyle = '#FFF7D6';
    ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ 2027 新年限定 · VIP 好运凭证 ✨', W / 2, 108);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('2027 暴富上岸通行证', W / 2, 168);

    // Holder info
    ctx.fillStyle = '#3E3028';
    ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('持证人：薛老师 / 薛老大 / 薛老板', W / 2, 250);

    ctx.fillStyle = '#8C7465';
    ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('有效期：2027.01.01 — 2027.12.31（无限续期）', W / 2, 286);

    // Center visual: polaroid photo + E7 smiling cat badge
    const [photo, catSticker] = await Promise.all([
      loadImg(fortune.photo),
      loadImg('assets/e7_laugh_cat.jpg')
    ]);

    // Polaroid card on left, Fortune box on right
    const boxY = 318;
    if (photo) {
      ctx.save();
      ctx.translate(168, boxY + 135);
      ctx.rotate(-0.04);
      roundRect(ctx, -104, -128, 208, 252, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = 'rgba(130, 88, 52, 0.18)';
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#EFE0CE';
      ctx.stroke();

      // Crop cover image into 184x196
      ctx.save();
      roundRect(ctx, -92, -114, 184, 196, 10);
      ctx.clip();
      const scale = Math.max(184 / photo.width, 196 / photo.height);
      const dw = photo.width * scale;
      const dh = photo.height * scale;
      ctx.drawImage(photo, -dw / 2, -16 - dh / 2, dw, dh);
      ctx.restore();

      ctx.fillStyle = '#7A675B';
      ctx.font = 'bold 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('2027 · 一路生花', 0, 108);
      ctx.restore();
    }

    // Fortune Stick Panel on right
    roundRect(ctx, 294, boxY + 8, 390, 250, 22);
    ctx.fillStyle = '#FFF5DF';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#F4C56A';
    ctx.stroke();

    roundRect(ctx, 320, boxY + 28, 210, 38, 19);
    ctx.fillStyle = '#E84D4D';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fortune.grade, 425, boxY + 53);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#3E3028';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(fortune.title, 320, boxY + 106);

    ctx.fillStyle = '#6B5548';
    ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(fortune.line1, 320, boxY + 150);
    ctx.fillText(fortune.line2, 320, boxY + 184);

    ctx.fillStyle = '#C96F12';
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`年度关键词：【${fortune.luckyWord}】`, 320, boxY + 230);

    // 6 Buff Stamps Section
    ctx.textAlign = 'center';
    ctx.fillStyle = '#3E3028';
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('—— 已激活 2027 六大好运 Buff ——', W / 2, 636);

    const stamps = [
      { label: '📚 六级稳过 550+', bg: '#FFF0E6', fg: '#D4572A' },
      { label: '🏫 教资一次上岸', bg: '#E8F6FF', fg: '#1F7AB2' },
      { label: '💰 薛老板赚大钱', bg: '#FFF5D6', fg: '#B87409' },
      { label: '🍔 吃喝快乐不胖', bg: '#FFEBF0', fg: '#CF456A' },
      { label: '🪿 鹅鸭杀把把爽起', bg: '#F0EBFF', fg: '#6847B8' },
      { label: '🌙 少熬夜少喝奶茶', bg: '#E6F8EF', fg: '#23855A' }
    ];

    stamps.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const sx = 66 + col * 316;
      const sy = 666 + row * 78;
      roundRect(ctx, sx, sy, 300, 62, 18);
      ctx.fillStyle = st.bg;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = st.fg + '44';
      ctx.stroke();

      ctx.fillStyle = st.fg;
      ctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.label, sx + 150, sy + 39);
    });

    // Dashed ticket tear line
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#E6CEB2';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 926);
    ctx.lineTo(W - 64, 926);
    ctx.stroke();
    ctx.restore();

    // Footer Sign-off & Sticker
    if (catSticker) {
      ctx.save();
      roundRect(ctx, 76, 954, 108, 108, 22);
      ctx.clip();
      ctx.drawImage(catSticker, 76, 954, 108, 108);
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#3E3028';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('新的一年，愿你万事顺意！', 206, 996);

    ctx.fillStyle = '#E84D4D';
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('签发人：永远爱你的 刘小弟', 206, 1044);

    // Cute Stamp Circle
    ctx.save();
    ctx.translate(632, 1010);
    ctx.rotate(-0.18);
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 77, 77, 0.78)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(232, 77, 77, 0.85)';
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('好运核准', 0, -4);
    ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('2027', 0, 20);
    ctx.restore();

    return c.toDataURL('image/png');
  }

  async function drawFortune() {
    if (drawingFortune) return;
    drawingFortune = true;
    shakerCup.classList.add('shaking');
    btnDraw.disabled = true;
    SFX.pop();

    await new Promise((r) => setTimeout(r, 780));
    shakerCup.classList.remove('shaking');

    let idx = Math.floor(Math.random() * FORTUNES.length);
    if (idx === lastFortuneIdx) idx = (idx + 1) % FORTUNES.length;
    lastFortuneIdx = idx;
    const f = FORTUNES[idx];

    fortuneBanner.innerHTML = `🎋 <strong>${f.grade} · ${f.title}</strong><br />${f.line1}<br />${f.line2}`;
    const dataUrl = await generatePassImage(f);
    passImg.src = dataUrl;
    btnDownload.href = dataUrl;
    passResult.classList.remove('hidden');

    SFX.fanfare();
    spawnFirework(window.innerWidth * 0.3, window.innerHeight * 0.35, 24);
    spawnFirework(window.innerWidth * 0.7, window.innerHeight * 0.35, 24);
    spawnCoins(window.innerWidth * 0.5, window.innerHeight * 0.4, 14);

    btnDraw.classList.add('hidden');
    btnDraw.disabled = false;
    drawingFortune = false;
  }

  btnDraw.addEventListener('click', drawFortune);
  document.getElementById('fortune-shaker').addEventListener('click', drawFortune);
  btnRedraw.addEventListener('click', drawFortune);

  // ==================== INIT ====================
  tickCountdown();
  setInterval(tickCountdown, 1000);
  syncViewByTime();
})();
