/**
 * SignGuard AI — Web Application Controller (app.js)
 * Connects the UI in index.html with the trained ML engine in script.js.
 */
(function () {
  'use strict';

  const engine = window.SignGuardEngine;
  const model = window.SIGNGUARD_MODEL;
  const samples = window.SIGNGUARD_SAMPLES;

  // DOM References
  const el = {
    modelStatusPill: document.getElementById('modelStatusPill'),
    toggleModelCardBtn: document.getElementById('toggleModelCardBtn'),
    evalSection: document.getElementById('evalSection'),
    splitWD: document.getElementById('splitWD'),
    splitRand: document.getElementById('splitRand'),
    benchTableBody: document.getElementById('benchTableBody'),
    evalNote: document.getElementById('evalNote'),
    cmSplitLabel: document.getElementById('cmSplitLabel'),
    cmTN: document.getElementById('cmTN'),
    cmFP: document.getElementById('cmFP'),
    cmFN: document.getElementById('cmFN'),
    cmTP: document.getElementById('cmTP'),
    cmCaption: document.getElementById('cmCaption'),

    tabUpload: document.getElementById('tabUpload'),
    tabDraw: document.getElementById('tabDraw'),
    uploadPanel: document.getElementById('uploadPanel'),
    drawPanel: document.getElementById('drawPanel'),

    fileInput: document.getElementById('fileInput'),
    dropZone: document.getElementById('dropZone'),
    loadSampleGenuine: document.getElementById('loadSampleGenuine'),
    loadSampleForged: document.getElementById('loadSampleForged'),

    drawCanvas: document.getElementById('drawCanvas'),
    drawHint: document.getElementById('drawHint'),
    clearDrawBtn: document.getElementById('clearDrawBtn'),
    useDrawingBtn: document.getElementById('useDrawingBtn'),

    previewBox: document.getElementById('previewBox'),
    previewFilename: document.getElementById('previewFilename'),
    previewMeta: document.getElementById('previewMeta'),
    previewCanvas: document.getElementById('previewCanvas'),
    clearImageBtn: document.getElementById('clearImageBtn'),
    viewModes: document.getElementById('viewModes'),
    skeletonLegend: document.getElementById('skeletonLegend'),

    errorBanner: document.getElementById('errorBanner'),
    analyzeBtn: document.getElementById('analyzeBtn'),
    analyzeSpinner: document.getElementById('analyzeSpinner'),
    analyzeIcon: document.getElementById('analyzeIcon'),
    analyzeText: document.getElementById('analyzeText'),

    emptyState: document.getElementById('emptyState'),
    reportBody: document.getElementById('reportBody'),
    reportTimestamp: document.getElementById('reportTimestamp'),
    verdictBanner: document.getElementById('verdictBanner'),
    verdictIcon: document.getElementById('verdictIcon'),
    verdictTitle: document.getElementById('verdictTitle'),
    confidenceLabel: document.getElementById('confidenceLabel'),
    confidenceValue: document.getElementById('confidenceValue'),
    progressFill: document.getElementById('progressFill'),
    observationBox: document.getElementById('observationBox'),
    observationList: document.getElementById('observationList'),
    votesGrid: document.getElementById('votesGrid'),
    metricsGrid: document.getElementById('metricsGrid'),

    historySection: document.getElementById('historySection'),
    historyList: document.getElementById('historyList'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  };

  // App State
  const state = {
    currentImage: null,       // HTMLImageElement or canvas
    currentName: '',
    currentThumbUrl: '',
    lastResult: null,
    activeView: 'original',
    history: [],
    hasDrawn: false,
    drawing: false,
    activeSplit: 'writerDisjoint',
  };

  // Verify model loaded
  if (!engine || !model) {
    showError('Model script (script.js) load nahi hui! Please ensure karein ki index.html, style.css, script.js aur app.js ek hi folder mein hain.');
    el.modelStatusPill.textContent = 'Model Missing';
    return;
  }

  // Initialize status badge & evaluation table
  el.modelStatusPill.innerHTML =
    `<span class="dot"></span>Model Ready &bull; ${model.trainedOn.totalSamples.toLocaleString()} Trained`;
  renderBenchmarks('writerDisjoint');

  // ============================================================
  // Error & Loading Helpers
  // ============================================================
  function showError(msg) {
    el.errorBanner.textContent = msg;
    el.errorBanner.classList.remove('hidden');
  }

  function clearError() {
    el.errorBanner.textContent = '';
    el.errorBanner.classList.add('hidden');
  }

  function setAnalyzing(busy) {
    el.analyzeBtn.disabled = busy || !state.currentImage;
    el.analyzeSpinner.classList.toggle('hidden', !busy);
    el.analyzeIcon.classList.toggle('hidden', busy);
    el.analyzeText.textContent = busy
      ? 'Analyzing stroke patterns...'
      : 'Analyze Signature';
  }

  // ============================================================
  // Input Mode Tabs (Upload / Draw)
  // ============================================================
  el.tabUpload.addEventListener('click', () => switchTab('upload'));
  el.tabDraw.addEventListener('click', () => switchTab('draw'));

  function switchTab(mode) {
    const isUpload = mode === 'upload';
    el.tabUpload.classList.toggle('active', isUpload);
    el.tabUpload.setAttribute('aria-selected', String(isUpload));
    el.tabDraw.classList.toggle('active', !isUpload);
    el.tabDraw.setAttribute('aria-selected', String(!isUpload));
    el.uploadPanel.classList.toggle('active', isUpload);
    el.drawPanel.classList.toggle('active', !isUpload);
  }

  // ============================================================
  // File Upload & Drag-and-Drop
  // ============================================================
  el.fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleFile(file);
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.dropZone.classList.remove('drag-over');
    });
  });

  el.dropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  function handleFile(file) {
    clearError();
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      showError('Please upload a valid PNG, JPG, JPEG, or WEBP signature image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      loadDataUrl(ev.target.result, file.name, `${(file.size / 1024).toFixed(1)} KB`);
    };
    reader.onerror = () => showError('Could not read the selected file.');
    reader.readAsDataURL(file);
  }

  function loadDataUrl(dataUrl, label, sizeNote = '') {
    clearError();
    const img = new Image();
    img.onload = () => {
      state.currentImage = img;
      state.currentName = label;
      state.currentThumbUrl = dataUrl;
      state.lastResult = null;
      state.activeView = 'original';

      el.previewFilename.textContent = label;
      el.previewMeta.textContent = `${img.naturalWidth} × ${img.naturalHeight} px${sizeNote ? ' • ' + sizeNote : ''}`;
      el.previewBox.classList.remove('hidden');
      el.viewModes.classList.add('hidden');
      el.skeletonLegend.classList.add('hidden');
      el.analyzeBtn.disabled = false;

      resetReportUI();
      drawOriginalPreview();
    };
    img.onerror = () => showError('Failed to decode the image. Try another PNG or JPG file.');
    img.src = dataUrl;
  }

  // Unseen test sample buttons
  el.loadSampleGenuine.addEventListener('click', () => {
    const s = samples.genuine;
    loadDataUrl(s.dataUrl, `${s.file} (Unseen Genuine)`, `Writer #${s.writerId}`);
  });

  el.loadSampleForged.addEventListener('click', () => {
    const s = samples.forged;
    loadDataUrl(s.dataUrl, `${s.file} (Unseen Forged)`, `Writer #${s.writerId}`);
  });

  el.clearImageBtn.addEventListener('click', () => {
    state.currentImage = null;
    state.currentName = '';
    state.lastResult = null;
    el.fileInput.value = '';
    el.previewBox.classList.add('hidden');
    el.analyzeBtn.disabled = true;
    clearError();
    resetReportUI();
  });

  // ============================================================
  // Interactive Signature Drawing Pad
  // ============================================================
  const dCtx = el.drawCanvas.getContext('2d');
  resetDrawPad();

  function resetDrawPad() {
    dCtx.fillStyle = '#ffffff';
    dCtx.fillRect(0, 0, el.drawCanvas.width, el.drawCanvas.height);
    dCtx.strokeStyle = '#1e293b';
    dCtx.lineWidth = 3.2;
    dCtx.lineCap = 'round';
    dCtx.lineJoin = 'round';
    state.hasDrawn = false;
    el.drawHint.classList.remove('hidden');
  }

  function getPadPos(e) {
    const rect = el.drawCanvas.getBoundingClientRect();
    const scaleX = el.drawCanvas.width / rect.width;
    const scaleY = el.drawCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  el.drawCanvas.addEventListener('pointerdown', (e) => {
    state.drawing = true;
    state.hasDrawn = true;
    el.drawHint.classList.add('hidden');
    el.drawCanvas.setPointerCapture(e.pointerId);
    const p = getPadPos(e);
    dCtx.beginPath();
    dCtx.moveTo(p.x, p.y);
  });

  el.drawCanvas.addEventListener('pointermove', (e) => {
    if (!state.drawing) return;
    const p = getPadPos(e);
    dCtx.lineTo(p.x, p.y);
    dCtx.stroke();
  });

  ['pointerup', 'pointercancel', 'pointerleave'].forEach((evt) => {
    el.drawCanvas.addEventListener(evt, () => {
      state.drawing = false;
    });
  });

  el.clearDrawBtn.addEventListener('click', resetDrawPad);

  el.useDrawingBtn.addEventListener('click', () => {
    if (!state.hasDrawn) {
      showError('Please draw a signature first before clicking "Use Drawing".');
      return;
    }
    const dataUrl = el.drawCanvas.toDataURL('image/png');
    loadDataUrl(dataUrl, 'Drawn Signature Sample', 'Live Pad');
  });

  // ============================================================
  // Preview Rendering (Original / Normalized Ink / Skeleton)
  // ============================================================
  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state.lastResult && btn.dataset.view !== 'original') return;
      state.activeView = btn.dataset.view;
      document.querySelectorAll('.view-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      renderCurrentPreview();
    });
  });

  function renderCurrentPreview() {
    el.skeletonLegend.classList.toggle('hidden', state.activeView !== 'skeleton');
    if (state.activeView === 'original') {
      drawOriginalPreview();
    } else if (state.lastResult) {
      drawNormalizedPreview(state.lastResult.visual, state.activeView === 'skeleton');
    }
  }

  function drawOriginalPreview() {
    if (!state.currentImage) return;
    const img = state.currentImage;
    const maxW = 560;
    const scale = Math.min(1, maxW / img.naturalWidth);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    el.previewCanvas.width = w;
    el.previewCanvas.height = h;
    const ctx = el.previewCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
  }

  function drawNormalizedPreview(vis, showSkeleton) {
    const scale = 3;
    const w = vis.NW * scale;
    const h = vis.NH * scale;
    el.previewCanvas.width = w;
    el.previewCanvas.height = h;
    const ctx = el.previewCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const imgData = ctx.createImageData(vis.NW, vis.NH);
    const src = showSkeleton ? vis.skel : vis.normBin;
    for (let i = 0; i < src.length; i++) {
      const p = i * 4;
      if (src[i]) {
        imgData.data[p] = showSkeleton ? 30 : 15;
        imgData.data[p + 1] = showSkeleton ? 41 : 23;
        imgData.data[p + 2] = showSkeleton ? 59 : 42;
        imgData.data[p + 3] = 255;
      } else {
        imgData.data[p] = 255;
        imgData.data[p + 1] = 255;
        imgData.data[p + 2] = 255;
        imgData.data[p + 3] = 255;
      }
    }

    const tmp = document.createElement('canvas');
    tmp.width = vis.NW;
    tmp.height = vis.NH;
    tmp.getContext('2d').putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, w, h);

    if (showSkeleton) {
      // Subtle grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      for (let gx = 1; gx < 6; gx++) {
        const x = (gx / 6) * w;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      for (let gy = 1; gy < 3; gy++) {
        const y = (gy / 3) * h;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      // Endpoints (emerald)
      ctx.fillStyle = '#10b981';
      for (const [x, y] of vis.endpointPts) {
        ctx.beginPath();
        ctx.arc(x * scale + scale / 2, y * scale + scale / 2, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Junctions (crimson)
      ctx.fillStyle = '#ef4444';
      for (const [x, y] of vis.junctionPts) {
        ctx.beginPath();
        ctx.arc(x * scale + scale / 2, y * scale + scale / 2, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ============================================================
  // Analysis Pipeline
  // ============================================================
  el.analyzeBtn.addEventListener('click', () => {
    if (!state.currentImage) return;
    clearError();
    setAnalyzing(true);

    // Defer briefly so spinner paints smoothly
    setTimeout(() => {
      try {
        const off = document.createElement('canvas');
        const img = state.currentImage;
        // Cap very huge phone photos cleanly for fast preprocessing
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        off.width = Math.max(1, Math.round(img.naturalWidth * scale));
        off.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = off.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(img, 0, 0, off.width, off.height);
        const imageData = ctx.getImageData(0, 0, off.width, off.height);

        const result = engine.analyzeImageData(imageData);
        if (result.error) {
          showError(result.error);
          setAnalyzing(false);
          return;
        }

        state.lastResult = result;
        renderReport(result);
        addToHistory(state.currentName, state.currentThumbUrl, result);

        el.viewModes.classList.remove('hidden');
        document.querySelectorAll('.view-btn').forEach((b) =>
          b.classList.toggle('active', b.dataset.view === state.activeView)
        );
        renderCurrentPreview();
      } catch (err) {
        console.error(err);
        showError('An error occurred while analyzing the signature: ' + err.message);
      } finally {
        setAnalyzing(false);
      }
    }, 180);
  });

  function resetReportUI() {
    el.emptyState.classList.remove('hidden');
    el.reportBody.classList.add('hidden');
    el.reportTimestamp.textContent = 'Awaiting input';
  }

  function renderReport(res) {
    el.emptyState.classList.add('hidden');
    el.reportBody.classList.remove('hidden');

    const now = new Date();
    el.reportTimestamp.textContent = `Analyzed at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;

    const cls = res.isGenuine ? 'genuine' : 'forged';
    el.verdictBanner.className = `verdict-banner ${cls}`;
    el.verdictIcon.innerHTML = res.isGenuine
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    el.verdictTitle.textContent = res.label;
    el.confidenceLabel.textContent = res.isGenuine ? 'Authenticity Confidence' : 'Forgery Confidence';
    el.confidenceValue.textContent = `${res.confidence.toFixed(2)}%`;

    el.progressFill.className = `progress-fill ${cls}`;
    el.progressFill.style.width = '0%';
    requestAnimationFrame(() => {
      el.progressFill.style.width = `${Math.max(3, Math.min(100, res.score * 100)).toFixed(1)}%`;
    });

    el.observationBox.className = `observation-box ${res.isGenuine ? '' : 'forged'}`;
    el.observationList.innerHTML = res.observations.map((n) => `<li>${escapeHtml(n)}</li>`).join('');

    // Per-model votes
    const votes = [
      { name: 'Random Forest (80 trees)', p: res.modelVotes.randomForest, weight: '45%' },
      { name: 'MLP Neural Net', p: res.modelVotes.mlp, weight: '35%' },
      { name: 'Logistic Regression', p: res.modelVotes.logistic, weight: '20%' },
    ];
    el.votesGrid.innerHTML = votes
      .map((v) => {
        const g = v.p >= 0.5;
        const pct = (v.p * 100).toFixed(1);
        const barColor = g ? '#059669' : '#dc2626';
        return `
          <div class="vote-card">
            <div class="vote-name">${v.name} (${v.weight})</div>
            <div class="vote-val ${g ? 'genuine' : 'forged'}">${g ? 'Genuine' : 'Forged'} &bull; ${pct}%</div>
            <div class="vote-bar"><div style="width:${pct}%;background:${barColor};"></div></div>
          </div>`;
      })
      .join('');

    // Forensic metrics vs dataset averages
    const m = res.metrics;
    const b = res.benchmarks;
    const rows = [
      { name: 'Continuity Score', val: `${m.continuityScore.toFixed(1)}%`, ref: `Avg Genuine: ${b.continuityScore.org.toFixed(1)}% • Forged: ${b.continuityScore.forg.toFixed(1)}%` },
      { name: 'Tremor Index', val: m.tremorIndex.toFixed(3), ref: `Lower is smoother (Org: ${b.tremorIndex.org.toFixed(3)} • Forg: ${b.tremorIndex.forg.toFixed(3)})` },
      { name: 'Pressure Consistency', val: `${m.pressureConsistency.toFixed(1)}%`, ref: `Avg Genuine: ${b.pressureConsistency.org.toFixed(1)}% • Forged: ${b.pressureConsistency.forg.toFixed(1)}%` },
      { name: 'Stroke Width (norm.)', val: `${m.strokeWidth.toFixed(2)} px`, ref: `Avg Genuine: ${b.strokeWidth.org.toFixed(2)} • Forged: ${b.strokeWidth.forg.toFixed(2)}` },
      { name: 'Aspect Ratio (W/H)', val: m.aspectRatio.toFixed(2), ref: `Avg Genuine: ${b.aspectRatio.org.toFixed(2)} • Forged: ${b.aspectRatio.forg.toFixed(2)}` },
      { name: 'Slant Angle', val: `${m.slantAngleDeg.toFixed(1)}°`, ref: `Avg Genuine: ${b.slantAngleDeg.org.toFixed(1)}° • Forged: ${b.slantAngleDeg.forg.toFixed(1)}°` },
      { name: 'Junction Ratio', val: `${m.junctionRatio.toFixed(2)}% (${m.junctions})`, ref: `Skeleton CN≥3 (Org: ${b.junctionRatio.org.toFixed(2)}% • Forg: ${b.junctionRatio.forg.toFixed(2)}%)` },
      { name: 'Endpoint Ratio', val: `${m.endpointRatio.toFixed(2)}% (${m.endpoints})`, ref: `Skeleton CN=1 • ${m.components} main strokes` },
    ];
    el.metricsGrid.innerHTML = rows
      .map(
        (r) => `
        <div class="metric-item">
          <div class="metric-top">
            <span class="metric-name">${r.name}</span>
            <span class="metric-value">${r.val}</span>
          </div>
          <div class="metric-ref">${r.ref}</div>
        </div>`
      )
      .join('');
  }

  // ============================================================
  // Model Benchmarks Panel
  // ============================================================
  el.toggleModelCardBtn.addEventListener('click', () => {
    const isHidden = el.evalSection.classList.toggle('hidden');
    el.toggleModelCardBtn.textContent = isHidden ? 'Model Benchmarks' : 'Hide Benchmarks';
    if (!isHidden) {
      el.evalSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  el.splitWD.addEventListener('click', () => renderBenchmarks('writerDisjoint'));
  el.splitRand.addEventListener('click', () => renderBenchmarks('randomStratified'));

  function renderBenchmarks(splitKey) {
    state.activeSplit = splitKey;
    const isWD = splitKey === 'writerDisjoint';
    el.splitWD.classList.toggle('active', isWD);
    el.splitRand.classList.toggle('active', !isWD);

    const data = model.evaluation[splitKey];
    const rows = [
      { key: 'logistic', label: 'Logistic Regression (L2)' },
      { key: 'mlp', label: 'MLP Neural Network (110→48→24→1)' },
      { key: 'randomForest', label: 'Random Forest (80 Trees)' },
      { key: 'ensemble', label: 'Deployed Ensemble (RF + MLP + LR)', hi: true },
    ];
    const pct = (x) => `${(x * 100).toFixed(2)}%`;

    el.benchTableBody.innerHTML = rows
      .map((r) => {
        const m = data[r.key];
        return `
          <tr class="${r.hi ? 'highlight' : ''}">
            <td>${r.label}</td>
            <td>${pct(m.acc)}</td>
            <td>${pct(m.prec)}</td>
            <td>${pct(m.rec)}</td>
            <td>${pct(m.f1)}</td>
            <td>${pct(m.auc)}</td>
          </tr>`;
      })
      .join('');

    const ens = data.ensemble;
    el.cmSplitLabel.textContent = isWD ? '528 unseen-writer images' : '528 random test images';
    el.cmTN.textContent = `TN: ${ens.tn}`;
    el.cmFP.textContent = `FP: ${ens.fp}`;
    el.cmFN.textContent = `FN: ${ens.fn}`;
    el.cmTP.textContent = `TP: ${ens.tp}`;
    el.cmCaption.textContent = `Accuracy: ${pct(ens.acc)} • F1: ${pct(ens.f1)} • ROC-AUC: ${pct(ens.auc)}`;

    el.evalNote.textContent = isWD
      ? `Strict evaluation: Trained on 44 writers (2,112 images) and tested on 11 completely unseen writers (#${model.trainedOn.testWriters.join(', #')}, 528 images). The deployed browser model uses these writer-disjoint weights so it avoids memorizing specific writers.`
      : 'Image-level stratified 80/20 split (2,112 train / 528 test across all 55 writers) for comparison with standard notebook evaluations. Preprocessing strips background paper grayness so predictions rely on stroke geometry, HOG, tremor & skeleton structure.';
  }

  // ============================================================
  // Session History
  // ============================================================
  function addToHistory(name, thumbUrl, res) {
    state.history.unshift({
      name,
      thumbUrl,
      isGenuine: res.isGenuine,
      shortLabel: res.shortLabel,
      confidence: res.confidence,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    state.history = state.history.slice(0, 8);
    renderHistory();
  }

  function renderHistory() {
    el.historySection.classList.toggle('hidden', state.history.length === 0);
    el.historyList.innerHTML = state.history
      .map(
        (h) => `
        <div class="history-item">
          <img class="history-thumb" src="${h.thumbUrl}" alt="" />
          <div class="history-info">
            <div class="history-name" title="${escapeHtml(h.name)}">${escapeHtml(h.name)}</div>
            <div class="history-meta ${h.isGenuine ? 'genuine' : 'forged'}">
              ${h.shortLabel} &bull; ${h.confidence.toFixed(1)}% &bull; ${h.time}
            </div>
          </div>
        </div>`
      )
      .join('');
  }

  el.clearHistoryBtn.addEventListener('click', () => {
    state.history = [];
    renderHistory();
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
})();

