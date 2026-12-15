(() => {
  const STORAGE_PREFIX = 'interactive_flow_canvas_v1';

  /* ======================== DEFAULT BLANK STATE ======================== */
  function createBlankData() {
    return {
      schemaVersion: '1.0',
      version: 1,
      savedAt: 0,
      meta: {
        badge: 'FC',
        title: '交互式流程画板',
        subtitle: '自由编排业务流程、系统架构与信息流'
      },
      activeViewId: 'v_main',
      views: [
        {
          id: 'v_main',
          name: '主流程视图',
          zones: [],
          groups: [],
          nodes: [],
          edges: []
        }
      ]
    };
  }

  /* ======================== STORAGE & MIGRATION ======================== */
  function getFileStorageKey() {
    const path = (window.location && window.location.pathname) ? window.location.pathname : 'default';
    let hash = 0;
    for (let i = 0; i < path.length; i++) hash = ((hash << 5) - hash + path.charCodeAt(i)) | 0;
    return `${STORAGE_PREFIX}_${(hash >>> 0).toString(36)}`;
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (!Array.isArray(raw.views) || !raw.views.length) return null;
    raw.meta = Object.assign({ badge: 'FC', title: '交互式流程画板', subtitle: '自由编排业务流程、系统架构与信息流' }, raw.meta || {});
    raw.views.forEach(v => {
      v.zones = Array.isArray(v.zones) ? v.zones : [];
      v.groups = Array.isArray(v.groups) ? v.groups : [];
      v.nodes = Array.isArray(v.nodes) ? v.nodes : [];
      v.edges = Array.isArray(v.edges) ? v.edges : [];
    });
    if (!raw.views.some(v => v.id === raw.activeViewId)) {
      raw.activeViewId = raw.views[0].id;
    }
    return raw;
  }

  function readEmbeddedState() {
    try {
      const el = document.getElementById('embeddedState');
      if (!el || !el.textContent.trim()) return null;
      return normalizeState(JSON.parse(el.textContent));
    } catch { return null; }
  }

  function loadState() {
    const embedded = readEmbeddedState();
    let localSaved = null;
    try {
      const raw = localStorage.getItem(getFileStorageKey());
      if (raw) localSaved = normalizeState(JSON.parse(raw));
    } catch {}

    if (embedded && localSaved) {
      return (embedded.savedAt || 0) >= (localSaved.savedAt || 0) ? embedded : localSaved;
    }
    return localSaved || embedded || createBlankData();
  }

  /* ======================== RUNTIME STATE ======================== */
  let state = loadState();
  let undoStack = [];
  let redoStack = [];
  let selectedType = null; // 'node' | 'edge' | 'zone' | null
  let selectedId = null;
  let connectMode = false;
  let connectSourceId = null;
  let presenting = false;

  let panX = 40, panY = 30, scale = 1;
  let isPanning = false, panStartX = 0, panStartY = 0;
  let dragNode = null, dragOffsetX = 0, dragOffsetY = 0, dragMoved = false;
  let dragZone = null, resizeZone = null, zoneStartRect = null, pointerStart = null;
  let dragEdgeCtrl = null;

  function currentView() {
    return state.views.find(v => v.id === state.activeViewId) || state.views[0];
  }

  function persistState() {
    try {
      state.savedAt = Date.now();
      localStorage.setItem(getFileStorageKey(), JSON.stringify(state));
    } catch {}
  }

  function pushHistory() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(state));
    state = normalizeState(JSON.parse(undoStack.pop())) || createBlankData();
    selectedType = null; selectedId = null;
    persistState();
    renderAll();
    updateHistoryButtons();
    showToast('已撤销');
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(state));
    state = normalizeState(JSON.parse(redoStack.pop())) || createBlankData();
    selectedType = null; selectedId = null;
    persistState();
    renderAll();
    updateHistoryButtons();
    showToast('已重做');
  }

  /* ======================== DOM REFS ======================== */
  const viewport = document.getElementById('viewport');
  const stage = document.getElementById('stage');
  const zonesLayer = document.getElementById('zonesLayer');
  const zoneHeadersLayer = document.getElementById('zoneHeadersLayer');
  const edgesSvg = document.getElementById('edgesSvg');
  const nodesLayer = document.getElementById('nodesLayer');
  const viewTabsWrap = document.getElementById('viewTabsWrap');
  const emptyGuide = document.getElementById('emptyGuide');
  const inspectorTitle = document.getElementById('inspectorTitle');
  const inspectorBody = document.getElementById('inspectorBody');
  const btnCloseSelect = document.getElementById('btnCloseSelect');
  const zoomVal = document.getElementById('zoomVal');
  const connectBanner = document.getElementById('connectBanner');
  const connectHint = document.getElementById('connectHint');
  const btnConnectMode = document.getElementById('btnConnectMode');
  const btnUndo = document.getElementById('btnUndo');
  const btnRedo = document.getElementById('btnRedo');
  const docTitleEl = document.getElementById('docTitle');
  const docSubEl = document.getElementById('docSub');
  const brandBadgeEl = document.getElementById('brandBadge');
  const exportMenu = document.getElementById('exportMenu');
  const presentHint = document.getElementById('presentHint');
  const presentDock = document.getElementById('presentDock');
  const toastEl = document.getElementById('toast');
  const jsonFileInput = document.getElementById('jsonFileInput');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2300);
  }

  function updateHistoryButtons() {
    btnUndo.disabled = undoStack.length === 0;
    btnRedo.disabled = redoStack.length === 0;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function parseTag(raw) {
    const s = String(raw || '').trim();
    const m = s.match(/^(.*?)[:：](blue|cyan|green|amber|purple|red|slate)$/i);
    if (m && m[1].trim()) return { text: m[1].trim(), color: m[2].toLowerCase() };
    return { text: s, color: '' };
  }

  function applyTransform() {
    stage.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    zoomVal.textContent = `${Math.round(scale * 100)}%`;
  }

  function screenToStage(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / scale,
      y: (clientY - rect.top) / scale
    };
  }

  function fitToViewport() {
    const view = currentView();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    view.zones.forEach(z => {
      minX = Math.min(minX, z.x); minY = Math.min(minY, z.y);
      maxX = Math.max(maxX, z.x + z.w); maxY = Math.max(maxY, z.y + z.h);
    });
    view.nodes.forEach(n => {
      const r = getNodeRect(n);
      minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
    });
    if (!isFinite(minX)) {
      panX = 40; panY = 30; scale = 1; applyTransform(); return;
    }
    const rect = viewport.getBoundingClientRect();
    const pad = presenting ? 36 : 48;
    const cw = Math.max(120, maxX - minX);
    const ch = Math.max(120, maxY - minY);
    const aw = Math.max(200, rect.width - pad * 2);
    const ah = Math.max(200, rect.height - pad * 2);
    scale = Math.min(1.25, Math.max(0.35, Math.min(aw / cw, ah / ch)));
    panX = (rect.width - cw * scale) / 2 - minX * scale;
    panY = (rect.height - ch * scale) / 2 - minY * scale;
    applyTransform();
  }

  /* ======================== RENDERING ======================== */
  function renderAll() {
    renderHeaderMeta();
    renderViewTabs();
    renderZones();
    renderNodes();
    renderEdges();
    renderInspector();
    const view = currentView();
    emptyGuide.classList.toggle('visible', !presenting && view.nodes.length === 0 && view.zones.length === 0);
    updateHistoryButtons();
  }

  function renderHeaderMeta() {
    if (document.activeElement !== docTitleEl) docTitleEl.textContent = state.meta.title || '交互式流程画板';
    if (document.activeElement !== docSubEl) docSubEl.textContent = state.meta.subtitle || '';
    brandBadgeEl.textContent = state.meta.badge || 'FC';
    document.title = state.meta.title || '交互式流程画板';
  }

  function renderViewTabs() {
    viewTabsWrap.innerHTML = '';
    state.views.forEach(v => {
      const btn = document.createElement('button');
      btn.className = `view-tab ${v.id === state.activeViewId ? 'active' : ''}`;
      btn.innerHTML = `<span class="tab-dot"></span><span>${escapeHtml(v.name)}</span>${state.views.length > 1 ? '<span class="tab-close" title="删除视图">×</span>' : ''}`;
      btn.addEventListener('click', (e) => {
        if (e.target.classList.contains('tab-close')) {
          e.stopPropagation();
          if (!confirm(`确定删除视图「${v.name}」吗？`)) return;
          pushHistory();
          state.views = state.views.filter(x => x.id !== v.id);
          if (state.activeViewId === v.id) state.activeViewId = state.views[0].id;
          selectedType = null; selectedId = null;
          persistState(); renderAll(); fitToViewport();
          return;
        }
        if (state.activeViewId !== v.id) {
          state.activeViewId = v.id;
          selectedType = null; selectedId = null;
          setConnectMode(false);
          persistState(); renderAll(); fitToViewport();
        }
      });
      btn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const nextName = prompt('重命名当前视图：', v.name);
        if (nextName && nextName.trim()) {
          pushHistory();
          v.name = nextName.trim();
          persistState(); renderViewTabs();
        }
      });
      viewTabsWrap.appendChild(btn);
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'view-tab-add';
    addBtn.textContent = '＋ 新建视图';
    addBtn.title = '新建视图页';
    addBtn.addEventListener('click', () => {
      pushHistory();
      const id = 'v_' + Date.now();
      state.views.push({ id, name: `视图 ${state.views.length + 1}`, zones: [], groups: [], nodes: [], edges: [] });
      state.activeViewId = id;
      selectedType = null; selectedId = null;
      persistState(); renderAll(); fitToViewport();
    });
    viewTabsWrap.appendChild(addBtn);
  }

  function renderZones() {
    const view = currentView();
    zonesLayer.innerHTML = '';
    zoneHeadersLayer.innerHTML = '';
    view.zones.forEach(z => {
      const el = document.createElement('div');
      el.className = `zone-box zone-${z.theme || 'blue'} ${selectedType === 'zone' && selectedId === z.id ? 'selected' : ''}`;
      el.dataset.zoneId = z.id;
      el.style.left = `${z.x}px`;
      el.style.top = `${z.y}px`;
      el.style.width = `${z.w}px`;
      el.style.height = `${z.h}px`;
      el.innerHTML = `<div class="zone-resize" title="拖拽调整区域大小"></div>`;

      const resizeEl = el.querySelector('.zone-resize');
      resizeEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || presenting) return;
        e.stopPropagation();
        pushHistory();
        resizeZone = z;
        pointerStart = screenToStage(e.clientX, e.clientY);
        zoneStartRect = { x: z.x, y: z.y, w: z.w, h: z.h };
      });
      zonesLayer.appendChild(el);

      const headerBar = document.createElement('div');
      headerBar.className = `zone-header-bar zh-${z.theme || 'blue'}`;
      headerBar.dataset.zoneHeaderId = z.id;
      headerBar.style.left = `${z.x + 14}px`;
      headerBar.style.top = `${z.y + 10}px`;
      headerBar.innerHTML = `
        <span class="zone-header">${escapeHtml(z.title || '分组区域')}</span>
        ${z.subtitle ? `<span class="zone-sub">${escapeHtml(z.subtitle)}</span>` : ''}
      `;
      headerBar.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || presenting || connectMode) return;
        e.stopPropagation();
        pushHistory();
        dragZone = z;
        pointerStart = screenToStage(e.clientX, e.clientY);
        zoneStartRect = { x: z.x, y: z.y, w: z.w, h: z.h };
      });
      headerBar.addEventListener('click', (e) => {
        e.stopPropagation();
        if (presenting || connectMode) return;
        selectedType = 'zone'; selectedId = z.id;
        renderZones(); renderNodes(); renderEdges(); renderInspector();
      });
      zoneHeadersLayer.appendChild(headerBar);
    });
  }

  function renderNodes() {
    const view = currentView();
    nodesLayer.innerHTML = '';
    view.nodes.forEach(node => {
      const el = document.createElement('div');
      el.className = `node-card theme-${node.theme || 'blue'}`;
      if (selectedType === 'node' && selectedId === node.id) el.classList.add('selected');
      if (connectMode && connectSourceId === node.id) el.classList.add('connect-source');
      el.dataset.id = node.id;
      el.style.left = `${node.x}px`;
      el.style.top = `${node.y}px`;
      el.style.width = `${node.w || 260}px`;
      el.style.minHeight = `${node.h || 80}px`;

      const tagsHtml = (node.tags || []).map(t => {
        const pt = parseTag(t);
        return `<span class="node-tag${pt.color ? ' tag-' + pt.color : ''}">${escapeHtml(pt.text)}</span>`;
      }).join('');
      const hasTopRow = node.role || node.carrier;

      el.innerHTML = `
        ${node.theme === 'danger' && node.badgeText ? `<div class="danger-stamp">${escapeHtml(node.badgeText)}</div>` : ''}
        ${hasTopRow ? `
          <div class="node-top-row">
            ${node.role ? `<span class="role-badge rc-${node.roleColor || 'blue'}">${escapeHtml(node.role)}</span>` : '<span></span>'}
            ${node.carrier ? `<span class="carrier-pill">${escapeHtml(node.carrier)}</span>` : ''}
          </div>` : ''}
        <div class="node-title">${escapeHtml(node.title || '未命名节点')}</div>
        ${node.subtitle ? `<div class="node-subtitle">${escapeHtml(node.subtitle)}</div>` : ''}
        ${tagsHtml ? `<div class="node-tags">${tagsHtml}</div>` : ''}
      `;

      el.addEventListener('mousedown', (e) => onNodeMouseDown(e, node));
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (dragMoved) { dragMoved = false; return; }
        onNodeClick(node);
      });
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (presenting || connectMode) return;
        const target = e.target.classList.contains('node-subtitle') ? e.target : el.querySelector('.node-title');
        const field = target.classList.contains('node-subtitle') ? 'subtitle' : 'title';
        startInlineEdit(target, node, field);
      });

      nodesLayer.appendChild(el);
    });
  }

  function startInlineEdit(domEl, node, field) {
    domEl.contentEditable = 'true';
    domEl.classList.add('editing');
    domEl.focus();
    const range = document.createRange();
    range.selectNodeContents(domEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);

    const prev = node[field] || '';
    const commit = () => {
      domEl.contentEditable = 'false';
      domEl.classList.remove('editing');
      const next = domEl.textContent.trim();
      if (next !== prev) {
        pushHistory();
        node[field] = next || (field === 'title' ? '未命名节点' : '');
        persistState();
        renderNodes();
        renderEdges();
        renderInspector();
      }
    };
    const onKey = (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); domEl.blur(); }
      if (ev.key === 'Escape') { domEl.textContent = prev; domEl.blur(); }
    };
    domEl.addEventListener('keydown', onKey);
    domEl.addEventListener('blur', () => {
      domEl.removeEventListener('keydown', onKey);
      commit();
    }, { once: true });
  }

  function getNodeRect(node) {
    const el = nodesLayer.querySelector(`.node-card[data-id="${CSS.escape(node.id)}"]`);
    const h = el ? el.offsetHeight : (node.h || 80);
    return { x: node.x, y: node.y, w: node.w || 260, h };
  }

  function computeAnchorPoints(fromNode, toNode, offsetX = 0) {
    const a = getNodeRect(fromNode);
    const b = getNodeRect(toNode);
    const acx = a.x + a.w / 2, acy = a.y + a.h / 2;
    const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
    const dx = bcx - acx, dy = bcy - acy;

    if (Math.abs(dx) > Math.max(a.w, b.w) * 0.72) {
      return dx > 0
        ? { x1: a.x + a.w, y1: acy, x2: b.x, y2: bcy }
        : { x1: a.x, y1: acy, x2: b.x + b.w, y2: bcy };
    }
    let x1 = acx + offsetX, x2 = bcx + offsetX;
    if (offsetX === 0) {
      const ovL = Math.max(a.x + 16, b.x + 16);
      const ovR = Math.min(a.x + a.w - 16, b.x + b.w - 16);
      if (ovR - ovL >= 24) {
        const sharedX = Math.round((ovL + ovR) / 2);
        x1 = sharedX;
        x2 = sharedX;
      }
    }
    return dy >= 0
      ? { x1, y1: a.y + a.h, x2, y2: b.y }
      : { x1, y1: a.y, x2, y2: b.y + b.h };
  }

  function computeEdgeGeometry(fromNode, toNode, edge) {
    const pts = computeAnchorPoints(fromNode, toNode, edge.offsetX || 0);
    const mx = (pts.x1 + pts.x2) / 2;
    const my = (pts.y1 + pts.y2) / 2;
    const dx = (edge.ctrlOffset && edge.ctrlOffset.dx) ? edge.ctrlOffset.dx : 0;
    const dy = (edge.ctrlOffset && edge.ctrlOffset.dy) ? edge.ctrlOffset.dy : 0;
    const cx = mx + dx;
    const cy = my + dy;
    const px = 0.25 * pts.x1 + 0.5 * cx + 0.25 * pts.x2;
    const py = 0.25 * pts.y1 + 0.5 * cy + 0.25 * pts.y2;
    const d = (dx === 0 && dy === 0)
      ? `M ${pts.x1} ${pts.y1} L ${pts.x2} ${pts.y2}`
      : `M ${pts.x1} ${pts.y1} Q ${cx} ${cy} ${pts.x2} ${pts.y2}`;
    return { ...pts, mx, my, cx, cy, px, py, d };
  }

  function renderEdges() {
    const view = currentView();
    const nodeMap = new Map(view.nodes.map(n => [n.id, n]));

    const defs = `
      <defs>
        <marker id="arrow-flow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#475569"/>
        </marker>
        <marker id="arrow-dashed" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#2563eb"/>
        </marker>
        <marker id="arrow-mapping" viewBox="0 0 12 12" refX="9.5" refY="6" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
          <path d="M 1 1.5 L 10.5 6 L 1 10.5 L 3.4 6 z" fill="#0284c7"/>
        </marker>
        <marker id="arrow-accent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#3370ff"/>
        </marker>
        <marker id="arrow-selected" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M 0 1 L 9 5 L 0 9 z" fill="#2563eb"/>
        </marker>
      </defs>
    `;

    let svgHtml = defs;

    (view.groups || []).forEach(grp => {
      const srcNodes = (grp.nodeIds || []).map(id => nodeMap.get(id)).filter(Boolean);
      const tgtNodes = (grp.targetNodeIds || []).map(id => nodeMap.get(id)).filter(Boolean);
      if (!srcNodes.length || !tgtNodes.length) return;
      const srcRects = srcNodes.map(getNodeRect);
      const tgtRects = tgtNodes.map(getNodeRect);
      const topY = Math.min(...srcRects.map(r => r.y)) + 8;
      const botY = Math.max(...srcRects.map(r => r.y + r.h)) - 8;
      const bx = Math.max(...srcRects.map(r => r.x + r.w)) + 16;
      const midY = (topY + botY) / 2;
      const tipX = bx + 22;
      const tgtLeftX = Math.min(...tgtRects.map(r => r.x)) - 6;
      const tgtMidY = (Math.min(...tgtRects.map(r => r.y)) + Math.max(...tgtRects.map(r => r.y + r.h))) / 2;
      const bracePath = `M ${bx} ${topY} Q ${bx+14} ${topY}, ${bx+14} ${topY+22} L ${bx+14} ${midY-20} Q ${bx+14} ${midY}, ${tipX} ${midY} Q ${bx+14} ${midY}, ${bx+14} ${midY+20} L ${bx+14} ${botY-22} Q ${bx+14} ${botY}, ${bx} ${botY}`;
      const sx = tipX + 6, mx = (sx + tgtLeftX) / 2;
      const arrowPath = `M ${sx} ${midY} C ${mx} ${midY}, ${mx} ${tgtMidY}, ${tgtLeftX} ${tgtMidY}`;
      svgHtml += `
        <g class="edge-group">
          <path d="${bracePath}" fill="none" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round"/>
          <path d="${arrowPath}" fill="none" stroke="#0284c7" stroke-width="6.5" stroke-linecap="round"/>
          <path d="${arrowPath}" fill="none" stroke="#f8fafc" stroke-width="2.3" stroke-linecap="round" marker-end="url(#arrow-mapping)"/>
          ${grp.label ? `<foreignObject x="${mx - 96}" y="${(midY + tgtMidY)/2 - 28}" width="192" height="36" style="overflow:visible"><div xmlns="http://www.w3.org/1999/xhtml" style="display:flex;justify-content:center;"><span class="edge-label-pill mapping-pill">${escapeHtml(grp.label)}</span></div></foreignObject>` : ''}
        </g>`;
    });

    view.edges.forEach(edge => {
      const fn = nodeMap.get(edge.from), tn = nodeMap.get(edge.to);
      if (!fn || !tn) return;
      const isSel = selectedType === 'edge' && selectedId === edge.id;
      const g = computeEdgeGeometry(fn, tn, edge);

      let strokeColor = '#475569', strokeWidth = 2.2, dash = '', marker = 'url(#arrow-flow)';
      if (edge.style === 'dashed') { strokeColor = '#2563eb'; dash = '6 4'; marker = 'url(#arrow-dashed)'; }
      else if (edge.style === 'accent') { strokeColor = '#3370ff'; strokeWidth = 2.5; dash = '7 4'; marker = 'url(#arrow-accent)'; }
      else if (edge.style === 'plus') { strokeColor = '#d97706'; dash = '4 4'; marker = ''; }
      if (isSel) { strokeColor = '#2563eb'; marker = edge.style === 'plus' ? '' : 'url(#arrow-selected)'; }

      let paths = '';
      if (edge.style === 'mapping') {
        const col = isSel ? '#2563eb' : '#0284c7';
        paths = `
          <path class="edge-path edge-path-main" d="${g.d}" stroke="${col}" stroke-width="6.5" stroke-linecap="round"/>
          <path class="edge-path" d="${g.d}" stroke="#f8fafc" stroke-width="2.3" stroke-linecap="round" marker-end="url(#arrow-mapping)"/>
        `;
      } else {
        paths = `<path class="edge-path edge-path-main" d="${g.d}" stroke="${strokeColor}" stroke-width="${strokeWidth}" ${dash ? `stroke-dasharray="${dash}"` : ''} ${marker ? `marker-end="${marker}"` : ''} stroke-linecap="round"/>`;
      }

      const labelHtml = edge.label ? `
        <foreignObject x="${g.px - 110}" y="${g.py - 16}" width="220" height="34" style="overflow:visible">
          <div xmlns="http://www.w3.org/1999/xhtml" class="edge-label-wrap" data-edge-id="${escapeHtml(edge.id)}" style="display:flex;justify-content:center;align-items:center;height:100%;">
            <span class="edge-label-pill ${edge.labelStyle || ''} ${isSel ? 'selected' : ''}">${escapeHtml(edge.label)}</span>
          </div>
        </foreignObject>` : '';

      const handleHtml = (isSel && !presenting) ? `
        <path class="edge-ctrl-guide" d="M ${g.x1} ${g.y1} L ${g.px} ${g.py} L ${g.x2} ${g.y2}"/>
        <circle class="edge-ctrl-handle" cx="${g.px}" cy="${g.py}" r="7" data-ctrl-edge="${escapeHtml(edge.id)}">
          <title>拖动调节连线拐点与弯曲度，双击恢复直线</title>
        </circle>` : '';

      svgHtml += `
        <g class="edge-group ${isSel ? 'selected' : ''}" data-edge-id="${escapeHtml(edge.id)}">
          ${paths}
          <path class="edge-hit" d="${g.d}" data-edge-id="${escapeHtml(edge.id)}"/>
          ${labelHtml}
          ${handleHtml}
        </g>`;
    });

    edgesSvg.innerHTML = svgHtml;

    edgesSvg.querySelectorAll('[data-edge-id]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (connectMode || presenting) return;
        selectedType = 'edge'; selectedId = el.dataset.edgeId;
        renderZones(); renderNodes(); renderEdges(); renderInspector();
      });
      el.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (connectMode || presenting) return;
        const edge = view.edges.find(ed => ed.id === el.dataset.edgeId);
        if (!edge) return;
        const next = prompt('编辑连线文字标签：', edge.label || '');
        if (next !== null) {
          pushHistory();
          edge.label = next.trim();
          persistState(); renderEdges(); renderInspector();
        }
      });
    });

    edgesSvg.querySelectorAll('[data-ctrl-edge]').forEach(handle => {
      handle.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        if (presenting) return;
        const edge = view.edges.find(ed => ed.id === handle.dataset.ctrlEdge);
        if (!edge) return;
        pushHistory();
        dragEdgeCtrl = edge;
      });
      handle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const edge = view.edges.find(ed => ed.id === handle.dataset.ctrlEdge);
        if (!edge) return;
        pushHistory();
        edge.ctrlOffset = { dx: 0, dy: 0 };
        persistState(); renderEdges();
        showToast('已重置连线为直线');
      });
    });
  }

  /* ======================== INSPECTOR ======================== */
  function renderInspector() {
    const view = currentView();

    if (selectedType === 'node') {
      const node = view.nodes.find(n => n.id === selectedId);
      if (!node) { selectedType = null; selectedId = null; renderInspector(); return; }
      inspectorTitle.textContent = '节点属性';
      btnCloseSelect.style.display = 'inline-flex';
      inspectorBody.innerHTML = `
        <div class="form-group">
          <label>节点标题（支持画布内双击直接改字）</label>
          <input class="form-control" id="f_title" value="${escapeHtml(node.title || '')}" />
        </div>
        <div class="form-group">
          <label>副标题 / 说明</label>
          <input class="form-control" id="f_subtitle" value="${escapeHtml(node.subtitle || '')}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>负责人 / 角色</label>
            <input class="form-control" id="f_role" value="${escapeHtml(node.role || '')}" placeholder="如：产品 / 研发" />
          </div>
          <div class="form-group">
            <label>角色标签色</label>
            <select class="form-control" id="f_roleColor">
              <option value="blue" ${(node.roleColor||'blue')==='blue'?'selected':''}>蓝色</option>
              <option value="green" ${node.roleColor==='green'?'selected':''}>绿色</option>
              <option value="amber" ${node.roleColor==='amber'?'selected':''}>橙色</option>
              <option value="purple" ${node.roleColor==='purple'?'selected':''}>紫色</option>
              <option value="cyan" ${node.roleColor==='cyan'?'selected':''}>青色</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>卡片样式主题</label>
            <select class="form-control" id="f_theme">
              <option value="blue" ${(node.theme||'blue')==='blue'?'selected':''}>蓝色（系统/核心）</option>
              <option value="amber" ${node.theme==='amber'?'selected':''}>琥珀（线下/手工）</option>
              <option value="feishu" ${node.theme==='feishu'?'selected':''}>浅蓝（目标/线上化）</option>
              <option value="purple" ${node.theme==='purple'?'selected':''}>紫色（预测/辅助）</option>
              <option value="green" ${node.theme==='green'?'selected':''}>绿色（完成/确认）</option>
              <option value="danger" ${node.theme==='danger'?'selected':''}>红色虚线（痛点/取消）</option>
              <option value="slate" ${node.theme==='slate'?'selected':''}>中性灰（通用）</option>
            </select>
          </div>
          <div class="form-group">
            <label>角标 / 载体（可选）</label>
            <input class="form-control" id="f_carrier" value="${escapeHtml(node.carrier || '')}" placeholder="如：ERP / 载体待定" />
          </div>
        </div>
        ${node.theme === 'danger' ? `
        <div class="form-group">
          <label>红色悬浮警示角标（可选）</label>
          <input class="form-control" id="f_badgeText" value="${escapeHtml(node.badgeText || '')}" placeholder="如：⊗ 拟取消 / 合并" />
        </div>` : ''}
        <div class="form-group">
          <label>标签（逗号分隔，可加 :cyan / :green / :purple / :amber / :red 单独上色）</label>
          <input class="form-control" id="f_tags" value="${escapeHtml((node.tags || []).join(', '))}" placeholder="例如：#2号车间:cyan, 灭菌计划:purple" />
        </div>
        <div class="form-group">
          <label>详细备注（导出 Markdown 时完整保留）</label>
          <textarea class="form-control" id="f_notes">${escapeHtml(node.notes || '')}</textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>宽度 (px)</label>
            <input type="number" class="form-control" id="f_w" value="${node.w || 260}" min="140" max="640" step="10" />
          </div>
          <div class="form-group">
            <label>最小高度 (px)</label>
            <input type="number" class="form-control" id="f_h" value="${node.h || 80}" min="56" max="280" step="6" />
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-top:4px;">
          <button class="btn" id="btnStartConnectFrom" style="flex:1;justify-content:center;">🔗 从此连线</button>
          <button class="btn btn-danger" id="btnDeleteNode">删除</button>
        </div>
      `;
      const bindInput = (id, fn) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', fn);
      };
      bindInput('f_title', e => { node.title = e.target.value; syncEdit(); });
      bindInput('f_subtitle', e => { node.subtitle = e.target.value; syncEdit(); });
      bindInput('f_role', e => { node.role = e.target.value; syncEdit(); });
      bindInput('f_carrier', e => { node.carrier = e.target.value; syncEdit(); });
      bindInput('f_badgeText', e => { node.badgeText = e.target.value; syncEdit(); });
      bindInput('f_tags', e => { node.tags = e.target.value.split(/[,，]/).map(s => s.trim()).filter(Boolean); syncEdit(); });
      bindInput('f_notes', e => { node.notes = e.target.value; persistState(); });
      bindInput('f_w', e => { node.w = Math.max(140, Number(e.target.value) || 260); syncEdit(); });
      bindInput('f_h', e => { node.h = Math.max(56, Number(e.target.value) || 80); syncEdit(); });
      document.getElementById('f_roleColor').addEventListener('change', e => { pushHistory(); node.roleColor = e.target.value; syncEdit(); });
      document.getElementById('f_theme').addEventListener('change', e => {
        pushHistory(); node.theme = e.target.value;
        if (node.theme === 'danger' && !node.badgeText) node.badgeText = '⊗ 拟优化';
        syncEdit(); renderInspector();
      });
      document.getElementById('btnStartConnectFrom').addEventListener('click', () => setConnectMode(true, node.id));
      document.getElementById('btnDeleteNode').addEventListener('click', () => {
        pushHistory();
        view.nodes = view.nodes.filter(n => n.id !== node.id);
        view.edges = view.edges.filter(ed => ed.from !== node.id && ed.to !== node.id);
        selectedType = null; selectedId = null;
        persistState(); renderAll();
      });
      return;
    }

    if (selectedType === 'edge') {
      const edge = view.edges.find(ed => ed.id === selectedId);
      if (!edge) { selectedType = null; selectedId = null; renderInspector(); return; }
      const fn = view.nodes.find(n => n.id === edge.from);
      const tn = view.nodes.find(n => n.id === edge.to);
      inspectorTitle.textContent = '连线属性';
      btnCloseSelect.style.display = 'inline-flex';
      inspectorBody.innerHTML = `
        <div class="summary-card">
          <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:4px;">当前流向</div>
          <div style="font-size:13px;font-weight:700;">${escapeHtml(fn ? fn.title : edge.from)} → ${escapeHtml(tn ? tn.title : edge.to)}</div>
        </div>
        <div class="form-group">
          <label>连线文字标签（双击连线也可直接编辑）</label>
          <input class="form-control" id="fe_label" value="${escapeHtml(edge.label || '')}" placeholder="输入流转条件或说明" />
        </div>
        <div class="form-group">
          <label>连线样式</label>
          <select class="form-control" id="fe_style">
            <option value="flow" ${(edge.style||'flow')==='flow'?'selected':''}>实线流程箭头（→）</option>
            <option value="dashed" ${edge.style==='dashed'?'selected':''}>虚线回调箭头（⇢）</option>
            <option value="mapping" ${edge.style==='mapping'?'selected':''}>双线跨区映射（⇒）</option>
            <option value="accent" ${edge.style==='accent'?'selected':''}>高亮同步虚线</option>
            <option value="plus" ${edge.style==='plus'?'selected':''}>组合连接线（无箭头）</option>
          </select>
        </div>
        <div class="form-group">
          <label>标签胶囊样式</label>
          <select class="form-control" id="fe_lstyle">
            <option value="" ${!edge.labelStyle?'selected':''}>默认白底</option>
            <option value="boxed" ${edge.labelStyle==='boxed'?'selected':''}>蓝色高亮框</option>
            <option value="mapping-pill" ${edge.labelStyle==='mapping-pill'?'selected':''}>青色映射标签</option>
            <option value="feishu-pill" ${edge.labelStyle==='feishu-pill'?'selected':''}>蓝底同步标签</option>
            <option value="plus-pill" ${edge.labelStyle==='plus-pill'?'selected':''}>圆形加号（+）</option>
          </select>
        </div>
        <div class="form-group">
          <label>平行偏移（双向并排线可设 ±65）</label>
          <input type="number" class="form-control" id="fe_offset" value="${edge.offsetX || 0}" step="10" />
        </div>
        <div class="tips-box">
          <strong>拐点调节提示：</strong>直接拖动连线中间的<strong>蓝色圆点</strong>可自由改变弯曲方向与弧度，双击圆点或点击下方按钮即可恢复直线。
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" id="btnResetBend" style="flex:1;justify-content:center;">↺ 恢复直线</button>
          <button class="btn" id="btnReverseEdge" style="flex:1;justify-content:center;">⇄ 反转方向</button>
        </div>
        <button class="btn btn-danger" id="btnDeleteEdge" style="justify-content:center;">删除连线</button>
      `;
      document.getElementById('fe_label').addEventListener('input', e => { edge.label = e.target.value; persistState(); renderEdges(); });
      document.getElementById('fe_style').addEventListener('change', e => { pushHistory(); edge.style = e.target.value; persistState(); renderEdges(); });
      document.getElementById('fe_lstyle').addEventListener('change', e => { pushHistory(); edge.labelStyle = e.target.value; persistState(); renderEdges(); });
      document.getElementById('fe_offset').addEventListener('input', e => { edge.offsetX = Number(e.target.value) || 0; persistState(); renderEdges(); });
      document.getElementById('btnResetBend').addEventListener('click', () => {
        pushHistory(); edge.ctrlOffset = { dx: 0, dy: 0 }; persistState(); renderEdges();
      });
      document.getElementById('btnReverseEdge').addEventListener('click', () => {
        pushHistory(); const t = edge.from; edge.from = edge.to; edge.to = t; persistState(); renderEdges(); renderInspector();
      });
      document.getElementById('btnDeleteEdge').addEventListener('click', () => {
        pushHistory(); view.edges = view.edges.filter(ed => ed.id !== edge.id);
        selectedType = null; selectedId = null; persistState(); renderEdges(); renderInspector();
      });
      return;
    }

    if (selectedType === 'zone') {
      const z = view.zones.find(x => x.id === selectedId);
      if (!z) { selectedType = null; selectedId = null; renderInspector(); return; }
      inspectorTitle.textContent = '分组 / 泳道区域';
      btnCloseSelect.style.display = 'inline-flex';
      inspectorBody.innerHTML = `
        <div class="form-group">
          <label>区域标题</label>
          <input class="form-control" id="fz_title" value="${escapeHtml(z.title || '')}" />
        </div>
        <div class="form-group">
          <label>区域说明（可选）</label>
          <input class="form-control" id="fz_sub" value="${escapeHtml(z.subtitle || '')}" />
        </div>
        <div class="form-group">
          <label>区域颜色主题</label>
          <select class="form-control" id="fz_theme">
            <option value="blue" ${(z.theme||'blue')==='blue'?'selected':''}>系统蓝</option>
            <option value="amber" ${z.theme==='amber'?'selected':''}>琥珀黄</option>
            <option value="feishu" ${z.theme==='feishu'?'selected':''}>亮蓝（线上平台）</option>
            <option value="purple" ${z.theme==='purple'?'selected':''}>淡紫</option>
            <option value="green" ${z.theme==='green'?'selected':''}>清新绿</option>
            <option value="slate" ${z.theme==='slate'?'selected':''}>中性灰</option>
          </select>
        </div>
        <div class="form-row">
          <div class="form-group"><label>宽度 (px)</label><input type="number" class="form-control" id="fz_w" value="${z.w}" step="20" /></div>
          <div class="form-group"><label>高度 (px)</label><input type="number" class="form-control" id="fz_h" value="${z.h}" step="20" /></div>
        </div>
        <button class="btn btn-danger" id="btnDeleteZone" style="justify-content:center;">删除区域（保留内部节点）</button>
      `;
      document.getElementById('fz_title').addEventListener('input', e => { z.title = e.target.value; persistState(); renderZones(); });
      document.getElementById('fz_sub').addEventListener('input', e => { z.subtitle = e.target.value; persistState(); renderZones(); });
      document.getElementById('fz_theme').addEventListener('change', e => { pushHistory(); z.theme = e.target.value; persistState(); renderZones(); });
      document.getElementById('fz_w').addEventListener('input', e => { z.w = Math.max(160, Number(e.target.value) || 400); persistState(); renderZones(); });
      document.getElementById('fz_h').addEventListener('input', e => { z.h = Math.max(120, Number(e.target.value) || 300); persistState(); renderZones(); });
      document.getElementById('btnDeleteZone').addEventListener('click', () => {
        pushHistory(); view.zones = view.zones.filter(x => x.id !== z.id);
        selectedType = null; selectedId = null; persistState(); renderAll();
      });
      return;
    }

    inspectorTitle.textContent = '画板概览';
    btnCloseSelect.style.display = 'none';
    inspectorBody.innerHTML = `
      <div class="summary-card">
        <h3>${escapeHtml(view.name)} · 统计</h3>
        <ul class="summary-list">
          <li><span>业务节点</span><strong>${view.nodes.length} 个</strong></li>
          <li><span>流转连线</span><strong>${view.edges.length} 条</strong></li>
          <li><span>分组 / 泳道区域</span><strong>${view.zones.length} 个</strong></li>
          <li><span>视图页总数</span><strong>${state.views.length} 页</strong></li>
        </ul>
      </div>
      <div class="tips-box">
        <strong>交互快捷键指南：</strong><br/>
        • <strong>双击画布空白处</strong>：快速创建节点<br/>
        • <strong>双击节点文字</strong>：原位直接修改标题/副标题<br/>
        • <strong>选中连线 + 拖蓝色圆点</strong>：自由调整拐点弯曲度<br/>
        • <strong>滚轮缩放 / 拖拽平移</strong>：编辑与全屏演示均支持<br/>
        • <strong>Ctrl+Z / Ctrl+Y</strong>：撤销 / 重做<br/>
        • <strong>Ctrl+S</strong>：直接保存含最新内容的独立新版 HTML
      </div>
    `;
  }

  function syncEdit() {
    persistState();
    renderNodes();
    renderEdges();
  }

  /* ======================== ACTIONS & INTERACTIONS ======================== */
  function addNodeAt(x, y) {
    pushHistory();
    const view = currentView();
    const id = 'n_' + Date.now();
    const node = {
      id,
      title: '新节点',
      subtitle: '双击编辑文字',
      role: '',
      roleColor: 'blue',
      theme: 'blue',
      carrier: '',
      tags: [],
      notes: '',
      x: Math.round(x / 4) * 4,
      y: Math.round(y / 4) * 4,
      w: 250,
      h: 78
    };
    view.nodes.push(node);
    selectedType = 'node'; selectedId = id;
    persistState(); renderAll();
    return node;
  }

  function addZoneCenter() {
    pushHistory();
    const view = currentView();
    const rect = viewport.getBoundingClientRect();
    const cx = (rect.width / 2 - panX) / scale - 220;
    const cy = (rect.height / 2 - panY) / scale - 180;
    const id = 'z_' + Date.now();
    view.zones.push({
      id,
      title: `分组区域 ${view.zones.length + 1}`,
      subtitle: '拖拽标题移动 · 拖拽右下角缩放',
      theme: view.zones.length % 2 === 0 ? 'blue' : 'amber',
      x: Math.round(cx / 10) * 10,
      y: Math.round(cy / 10) * 10,
      w: 440,
      h: 360
    });
    selectedType = 'zone'; selectedId = id;
    persistState(); renderAll();
  }

  function onNodeMouseDown(e, node) {
    if (e.button !== 0 || connectMode || presenting) return;
    if (e.target.isContentEditable) return;
    e.stopPropagation();
    dragNode = node;
    dragMoved = false;
    const pt = screenToStage(e.clientX, e.clientY);
    dragOffsetX = pt.x - node.x;
    dragOffsetY = pt.y - node.y;
    const el = nodesLayer.querySelector(`.node-card[data-id="${CSS.escape(node.id)}"]`);
    if (el) el.classList.add('dragging');
  }

  function onNodeClick(node) {
    if (presenting) return;
    if (connectMode) {
      if (!connectSourceId) {
        connectSourceId = node.id;
        connectHint.textContent = `已选起点【${node.title}】，请点击【终点节点】建立连线`;
        renderNodes();
      } else if (connectSourceId === node.id) {
        connectSourceId = null;
        connectHint.textContent = '连线模式：请先点击【起点节点】，再点击【终点节点】';
        renderNodes();
      } else {
        pushHistory();
        const view = currentView();
        const edge = {
          id: 'e_' + Date.now(),
          from: connectSourceId,
          to: node.id,
          label: '',
          style: 'flow',
          labelStyle: '',
          ctrlOffset: { dx: 0, dy: 0 }
        };
        view.edges.push(edge);
        setConnectMode(false);
        selectedType = 'edge'; selectedId = edge.id;
        persistState(); renderAll();
        showToast('已建立连线，拖动蓝色圆点可调弯曲度');
      }
      return;
    }
    selectedType = 'node'; selectedId = node.id;
    renderZones(); renderNodes(); renderEdges(); renderInspector();
  }

  viewport.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.empty-card') || e.target.closest('.canvas-controls') || e.target.closest('.connect-banner')) return;
    isPanning = true;
    panStartX = e.clientX - panX;
    panStartY = e.clientY - panY;
    viewport.classList.add('panning');
  });

  viewport.addEventListener('dblclick', (e) => {
    if (e.target.closest('.node-card') || e.target.closest('.zone-header-bar') || e.target.closest('.canvas-controls') || e.target.closest('.empty-card')) return;
    if (presenting) {
      fitToViewport();
      return;
    }
    if (connectMode) return;
    const pt = screenToStage(e.clientX, e.clientY);
    addNodeAt(pt.x - 125, pt.y - 39);
  });

  window.addEventListener('mousemove', (e) => {
    if (dragEdgeCtrl) {
      const view = currentView();
      const fn = view.nodes.find(n => n.id === dragEdgeCtrl.from);
      const tn = view.nodes.find(n => n.id === dragEdgeCtrl.to);
      if (fn && tn) {
        const pt = screenToStage(e.clientX, e.clientY);
        const a = computeAnchorPoints(fn, tn, dragEdgeCtrl.offsetX || 0);
        const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2;
        dragEdgeCtrl.ctrlOffset = {
          dx: Math.round((pt.x - mx) * 2),
          dy: Math.round((pt.y - my) * 2)
        };
        renderEdges();
      }
      return;
    }
    if (dragNode) {
      if (!dragMoved) { pushHistory(); dragMoved = true; }
      const pt = screenToStage(e.clientX, e.clientY);
      dragNode.x = Math.round((pt.x - dragOffsetX) / 4) * 4;
      dragNode.y = Math.round((pt.y - dragOffsetY) / 4) * 4;
      const el = nodesLayer.querySelector(`.node-card[data-id="${CSS.escape(dragNode.id)}"]`);
      if (el) { el.style.left = `${dragNode.x}px`; el.style.top = `${dragNode.y}px`; }
      renderEdges();
      return;
    }
    if (dragZone) {
      const pt = screenToStage(e.clientX, e.clientY);
      dragZone.x = Math.round((zoneStartRect.x + pt.x - pointerStart.x) / 4) * 4;
      dragZone.y = Math.round((zoneStartRect.y + pt.y - pointerStart.y) / 4) * 4;
      const el = zonesLayer.querySelector(`.zone-box[data-zone-id="${CSS.escape(dragZone.id)}"]`);
      if (el) { el.style.left = `${dragZone.x}px`; el.style.top = `${dragZone.y}px`; }
      const hdr = zoneHeadersLayer.querySelector(`.zone-header-bar[data-zone-header-id="${CSS.escape(dragZone.id)}"]`);
      if (hdr) { hdr.style.left = `${dragZone.x + 14}px`; hdr.style.top = `${dragZone.y + 10}px`; }
      return;
    }
    if (resizeZone) {
      const pt = screenToStage(e.clientX, e.clientY);
      resizeZone.w = Math.max(180, Math.round((zoneStartRect.w + pt.x - pointerStart.x) / 4) * 4);
      resizeZone.h = Math.max(120, Math.round((zoneStartRect.h + pt.y - pointerStart.y) / 4) * 4);
      const el = zonesLayer.querySelector(`.zone-box[data-zone-id="${CSS.escape(resizeZone.id)}"]`);
      if (el) { el.style.width = `${resizeZone.w}px`; el.style.height = `${resizeZone.h}px`; }
      return;
    }
    if (isPanning) {
      panX = e.clientX - panStartX;
      panY = e.clientY - panStartY;
      applyTransform();
    }
  });

  window.addEventListener('mouseup', () => {
    if (dragEdgeCtrl) { dragEdgeCtrl = null; persistState(); }
    if (dragNode) {
      const el = nodesLayer.querySelector(`.node-card[data-id="${CSS.escape(dragNode.id)}"]`);
      if (el) el.classList.remove('dragging');
      dragNode = null;
      if (dragMoved) persistState();
    }
    if (dragZone) { dragZone = null; persistState(); }
    if (resizeZone) { resizeZone = null; persistState(); renderInspector(); }
    if (isPanning) { isPanning = false; viewport.classList.remove('panning'); }
  });

  viewport.addEventListener('click', (e) => {
    if (connectMode || presenting) return;
    if (e.target.closest('.empty-card') || e.target.closest('.canvas-controls')) return;
    if (selectedType !== null) {
      selectedType = null; selectedId = null;
      renderZones(); renderNodes(); renderEdges(); renderInspector();
    }
  });

  viewport.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const next = Math.min(2.6, Math.max(0.25, scale * factor));
    panX = mx - (mx - panX) * (next / scale);
    panY = my - (my - panY) * (next / scale);
    scale = next;
    applyTransform();
  }, { passive: false });

  function setConnectMode(on, sourceId = null) {
    connectMode = on; connectSourceId = sourceId;
    btnConnectMode.classList.toggle('active', on);
    viewport.classList.toggle('connect-mode', on);
    connectBanner.classList.toggle('visible', on);
    if (on && sourceId) {
      const n = currentView().nodes.find(x => x.id === sourceId);
      connectHint.textContent = `已选起点【${n ? n.title : sourceId}】，请点击【终点节点】建立连线`;
    } else {
      connectHint.textContent = '连线模式：请先点击【起点节点】，再点击【终点节点】';
    }
    renderNodes();
  }

  /* ======================== IMMERSIVE FULLSCREEN PRESENTATION ======================== */
  let hintTimer = null;
  function flashPresentHint(text, ms = 1600) {
    presentHint.textContent = text;
    presentHint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => presentHint.classList.remove('show'), ms);
  }

  function renderPresentDock() {
    if (!presenting) { presentDock.innerHTML = ''; return; }
    const curIdx = state.views.findIndex(v => v.id === state.activeViewId);
    let html = '';
    if (state.views.length > 1) {
      html += `<button class="pd-btn" data-pd-nav="-1" title="上一页 (←)">‹</button>`;
      state.views.forEach((v, i) => {
        html += `<button class="pd-btn ${i === curIdx ? 'active' : ''}" data-pd-idx="${i}">${i + 1}. ${escapeHtml(v.name)}</button>`;
      });
      html += `<button class="pd-btn" data-pd-nav="1" title="下一页 (→)">›</button>`;
      html += `<span class="pd-sep"></span>`;
    }
    html += `<button class="pd-btn" data-pd-fit="1" title="重置视图 (0)">适应画面</button>`;
    html += `<button class="pd-btn exit" data-pd-exit="1" title="退出全屏 (Esc)">退出</button>`;
    presentDock.innerHTML = html;

    presentDock.querySelectorAll('[data-pd-idx]').forEach(btn => {
      btn.addEventListener('click', () => switchPresentView(Number(btn.dataset.pdIdx)));
    });
    presentDock.querySelectorAll('[data-pd-nav]').forEach(btn => {
      btn.addEventListener('click', () => stepPresentView(Number(btn.dataset.pdNav)));
    });
    const fitBtn = presentDock.querySelector('[data-pd-fit]');
    if (fitBtn) fitBtn.addEventListener('click', fitToViewport);
    const exitBtn = presentDock.querySelector('[data-pd-exit]');
    if (exitBtn) exitBtn.addEventListener('click', exitPresentation);
  }

  function switchPresentView(targetIdx) {
    if (targetIdx < 0 || targetIdx >= state.views.length) return;
    const nextView = state.views[targetIdx];
    if (!nextView) return;
    state.activeViewId = nextView.id;
    selectedType = null; selectedId = null;
    persistState();
    renderAll();
    renderPresentDock();
    setTimeout(fitToViewport, 30);
    flashPresentHint(`${targetIdx + 1} / ${state.views.length} · ${nextView.name}`, 1500);
  }

  function stepPresentView(delta) {
    if (state.views.length <= 1) return;
    const curIdx = state.views.findIndex(v => v.id === state.activeViewId);
    const nextIdx = curIdx + delta;
    if (nextIdx < 0) { flashPresentHint('已是第一页', 1100); return; }
    if (nextIdx >= state.views.length) { flashPresentHint('已是最后一页', 1100); return; }
    switchPresentView(nextIdx);
  }

  window.addEventListener('mousemove', (e) => {
    if (!presenting) return;
    const nearBottom = e.clientY >= window.innerHeight - 44;
    const onDock = Boolean(e.target && e.target.closest && e.target.closest('#presentDock'));
    if (nearBottom || onDock) {
      presentDock.classList.add('revealed');
    } else if (e.clientY < window.innerHeight - 86) {
      presentDock.classList.remove('revealed');
    }
  });

  function enterPresentation() {
    presenting = true;
    setConnectMode(false);
    closeExportMenu();
    selectedType = null; selectedId = null;
    document.body.classList.add('presenting');
    presentDock.classList.remove('revealed');
    renderAll();
    renderPresentDock();

    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {}

    setTimeout(fitToViewport, 80);

    const hintMsg = state.views.length > 1
      ? '全屏演示：←/→ 或 1-9 切页 · 鼠标贴底呼出切页条 · 滚轮缩放 · 拖拽移动 · 0 重置 · Esc 退出'
      : '全屏演示：滚轮缩放 · 拖拽移动 · 双击空白或按 0 重置视图 · Esc 退出';
    flashPresentHint(hintMsg, 2600);
  }

  function exitPresentation() {
    if (!presenting) return;
    presenting = false;
    presentHint.classList.remove('show');
    presentDock.classList.remove('revealed');
    document.body.classList.remove('presenting');
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {}
    renderAll();
    renderPresentDock();
    setTimeout(fitToViewport, 80);
  }

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && presenting) {
      presenting = false;
      presentHint.classList.remove('show');
      presentDock.classList.remove('revealed');
      document.body.classList.remove('presenting');
      renderAll();
      renderPresentDock();
      setTimeout(fitToViewport, 80);
    } else if (document.fullscreenElement && presenting) {
      setTimeout(fitToViewport, 80);
    }
  });

  /* ======================== UNIFIED EXPORT MENU ======================== */
  const btnExportMenu = document.getElementById('btnExportMenu');
  function closeExportMenu() { exportMenu.classList.remove('open'); }
  btnExportMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#exportWrap')) closeExportMenu();
  });

  exportMenu.querySelectorAll('.export-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.export;
      closeExportMenu();
      if (kind === 'html') exportSelfContainedHtml();
      else if (kind === 'markdown') openMarkdownExport();
      else if (kind === 'mermaid') openMermaidExport();
      else if (kind === 'svg') exportSvgFile();
      else if (kind === 'json') openJsonModal();
    });
  });

  /* ======================== GENERATORS ======================== */
  function generateMermaid(view) {
    const cleanId = id => String(id).replace(/[^a-zA-Z0-9_]/g, '_');
    const cleanTxt = s => String(s || '').replace(/"/g, "'").replace(/\n/g, ' ');
    const lines = ['flowchart TB'];

    const nodeZoneMap = new Map();
    view.nodes.forEach(n => {
      if (n.zone && view.zones.some(z => z.id === n.zone)) {
        nodeZoneMap.set(n.id, n.zone);
      } else {
        const cx = n.x + (n.w || 260) / 2, cy = n.y + (n.h || 80) / 2;
        const z = view.zones.find(z => cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h);
        if (z) nodeZoneMap.set(n.id, z.id);
      }
    });

    const placed = new Set();
    view.zones.forEach(z => {
      const zNodes = view.nodes.filter(n => nodeZoneMap.get(n.id) === z.id);
      if (!zNodes.length) return;
      lines.push(`  subgraph ${cleanId(z.id)}["${cleanTxt(z.title)}"]`);
      zNodes.forEach(n => {
        placed.add(n.id);
        lines.push(`    ${cleanId(n.id)}["${formatMermaidNodeLabel(n, cleanTxt)}"]`);
      });
      lines.push('  end');
    });

    view.nodes.filter(n => !placed.has(n.id)).forEach(n => {
      lines.push(`  ${cleanId(n.id)}["${formatMermaidNodeLabel(n, cleanTxt)}"]`);
    });

    if (view.edges.length) lines.push('');
    view.edges.forEach(ed => {
      const a = cleanId(ed.from), b = cleanId(ed.to);
      const lbl = ed.label ? `|"${cleanTxt(ed.label)}"|` : '';
      let arrow = '-->';
      if (ed.style === 'mapping') arrow = '==>';
      else if (ed.style === 'dashed' || ed.style === 'accent') arrow = '-.->';
      else if (ed.style === 'plus') arrow = '---';
      lines.push(`  ${a} ${arrow}${lbl} ${b}`);
    });

    (view.groups || []).forEach(grp => {
      const src = (grp.nodeIds || [])[Math.floor((grp.nodeIds || []).length / 2)];
      const tgt = (grp.targetNodeIds || [])[0];
      if (src && tgt) lines.push(`  ${cleanId(src)} ==>|"${cleanTxt(grp.label || '映射')}"| ${cleanId(tgt)}`);
    });

    lines.push('');
    lines.push('  classDef blue fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#0f172a;');
    lines.push('  classDef amber fill:#fffbeb,stroke:#d97706,stroke-width:2px,color:#0f172a;');
    lines.push('  classDef purple fill:#f5f3ff,stroke:#7c3aed,stroke-width:2px,color:#0f172a;');
    lines.push('  classDef green fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#0f172a;');
    lines.push('  classDef feishu fill:#eef4ff,stroke:#3370ff,stroke-width:2px,color:#1e3a8a;');
    lines.push('  classDef danger fill:#fef2f2,stroke:#dc2626,stroke-width:2px,stroke-dasharray: 5 5,color:#991b1b;');
    lines.push('  classDef slate fill:#f8fafc,stroke:#475569,stroke-width:2px,color:#0f172a;');
    view.nodes.forEach(n => lines.push(`  class ${cleanId(n.id)} ${n.theme || 'blue'};`));
    return lines.join('\n');
  }

  function formatMermaidNodeLabel(n, cleanTxt) {
    const parts = [];
    if (n.role) parts.push(`[${cleanTxt(n.role)}]`);
    const badge = (n.theme === 'danger' && n.badgeText) ? ` ${cleanTxt(n.badgeText)}` : '';
    parts.push(`<b>${cleanTxt(n.title)}${badge}</b>`);
    if (n.tags && n.tags.length) parts.push(`<i>${cleanTxt(n.tags.map(t => parseTag(t).text).join(' · '))}</i>`);
    return parts.join('<br/>');
  }

  function generateMarkdown() {
    const out = [];
    out.push(`# ${state.meta.title || '交互式流程画板'}`);
    if (state.meta.subtitle) out.push(`\n> ${state.meta.subtitle}`);
    out.push('');

    state.views.forEach((view, idx) => {
      out.push(`## ${idx + 1}. ${view.name}`);
      out.push('');
      out.push('### 流程图（Mermaid）');
      out.push('');
      out.push('```mermaid');
      out.push(generateMermaid(view));
      out.push('```');
      out.push('');

      if (view.zones.length) {
        out.push('### 分区 / 泳道说明');
        out.push('');
        view.zones.forEach(z => out.push(`- **${z.title}**${z.subtitle ? `：${z.subtitle}` : ''}`));
        out.push('');
      }

      if (view.nodes.length) {
        out.push('### 业务节点清单');
        out.push('');
        out.push('| 节点名称 | 负责人/角色 | 载体/状态 | 标签 | 说明与备注 |');
        out.push('| :--- | :--- | :--- | :--- | :--- |');
        view.nodes.forEach(n => {
          const esc = s => String(s || '-').replace(/\|/g, '\\|').replace(/\n/g, ' ');
          const desc = [n.subtitle, n.notes].filter(Boolean).join('；') || '-';
          out.push(`| **${esc(n.title)}** | ${esc(n.role)} | ${esc(n.carrier || n.badgeText)} | ${esc((n.tags||[]).map(t => parseTag(t).text).join('、'))} | ${esc(desc)} |`);
        });
        out.push('');
      }

      if (view.edges.length) {
        const nm = new Map(view.nodes.map(n => [n.id, n.title]));
        out.push('### 信息流转关系');
        out.push('');
        view.edges.forEach(ed => {
          const from = nm.get(ed.from) || ed.from;
          const to = nm.get(ed.to) || ed.to;
          out.push(`- **${from}** → **${to}**${ed.label ? `（${ed.label}）` : ''}`);
        });
        out.push('');
      }
    });
    return out.join('\n');
  }

  function buildStandaloneSvg(view) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    view.zones.forEach(z => { minX = Math.min(minX, z.x); minY = Math.min(minY, z.y); maxX = Math.max(maxX, z.x + z.w); maxY = Math.max(maxY, z.y + z.h); });
    view.nodes.forEach(n => { const r = getNodeRect(n); minX = Math.min(minX, r.x); minY = Math.min(minY, r.y); maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h); });
    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 800; maxY = 500; }
    minX -= 36; minY -= 36; maxX += 36; maxY += 36;
    const w = maxX - minX, h = maxY - minY;

    const zColors = {
      blue: ['#eff6ff', '#93c5fd', '#1d4ed8'], amber: ['#fffbeb', '#fcd34d', '#b45309'],
      purple: ['#f5f3ff', '#c4b5fd', '#6d28d9'], feishu: ['#eef4ff', '#60a5fa', '#3370ff'],
      green: ['#ecfdf5', '#6ee7b7', '#047857'], slate: ['#f1f5f9', '#cbd5e1', '#334155']
    };
    const nColors = {
      blue: ['#ffffff', '#2563eb', '#60a5fa'], amber: ['#ffffff', '#d97706', '#fbbf24'],
      purple: ['#ffffff', '#7c3aed', '#a78bfa'], green: ['#ffffff', '#059669', '#34d399'],
      feishu: ['#f5f9ff', '#3370ff', '#60a5fa'], danger: ['#fff5f5', '#dc2626', '#ef4444'],
      slate: ['#ffffff', '#475569', '#cbd5e1']
    };

    let body = `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="#f8fafc"/>`;
    // Layer 1: Zone backdrops
    view.zones.forEach(z => {
      const [bg, bd] = zColors[z.theme] || zColors.blue;
      body += `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="16" fill="${bg}" stroke="${bd}" stroke-width="2" stroke-dasharray="7 5"/>`;
    });

    // Layer 2: Edge strokes (behind zone headers so crossing lines never slice over titles)
    body += edgesSvg.innerHTML
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/g, '')
      .replace(/<circle[^>]*class="edge-ctrl-handle"[^>]*>[\s\S]*?<\/circle>/g, '')
      .replace(/<path[^>]*class="edge-ctrl-guide"[^>]*\/>/g, '');

    // Layer 3: Zone headers above edge strokes
    view.zones.forEach(z => {
      const [, , hd] = zColors[z.theme] || zColors.blue;
      const hw = Math.min(z.w - 28, Math.max(80, (z.title || '').length * 14 + 28));
      body += `
        <rect x="${z.x + 12}" y="${z.y + 10}" width="${hw + 4}" height="30" rx="15" fill="#f8fafc" fill-opacity="0.9"/>
        <rect x="${z.x + 14}" y="${z.y + 12}" width="${hw}" height="26" rx="13" fill="${hd}"/>
        <text x="${z.x + 26}" y="${z.y + 29}" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="12.5" font-weight="700" fill="#ffffff">${escapeHtml(z.title || '')}</text>
      `;
    });

    const nm = new Map(view.nodes.map(n => [n.id, n]));
    view.edges.forEach(ed => {
      if (!ed.label) return;
      const fn = nm.get(ed.from), tn = nm.get(ed.to);
      if (!fn || !tn) return;
      const g = computeEdgeGeometry(fn, tn, ed);
      const pw = Math.max(28, ed.label.length * 11 + 18);
      body += `
        <rect x="${g.px - pw/2}" y="${g.py - 12}" width="${pw}" height="24" rx="6" fill="#ffffff" stroke="${ed.labelStyle === 'boxed' ? '#2563eb' : '#cbd5e1'}" stroke-width="1.5"/>
        <text x="${g.px}" y="${g.py + 4}" text-anchor="middle" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="11.5" font-weight="700" fill="#1e293b">${escapeHtml(ed.label)}</text>
      `;
    });

    view.nodes.forEach(n => {
      const r = getNodeRect(n);
      const [bg, accent, border] = nColors[n.theme] || nColors.blue;
      const dash = n.theme === 'danger' ? 'stroke-dasharray="6 4"' : '';
      body += `
        <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="12" fill="${bg}" stroke="${border}" stroke-width="2" ${dash}/>
        <rect x="${r.x}" y="${r.y}" width="6" height="${r.h}" rx="3" fill="${accent}"/>
        ${n.role ? `<text x="${r.x + 16}" y="${r.y + 22}" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="11" font-weight="700" fill="${accent}">${escapeHtml(n.role)}</text>` : ''}
        <text x="${r.x + 16}" y="${r.y + (n.role ? 44 : 34)}" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="15" font-weight="800" fill="#0f172a">${escapeHtml(n.title || '')}</text>
        ${(n.tags && n.tags.length) ? `<text x="${r.x + 16}" y="${r.y + (n.role ? 64 : 56)}" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="11" fill="#475569">${escapeHtml(n.tags.map(t => parseTag(t).text).join(' · '))}</text>` : ''}
      `;
      if (n.theme === 'danger' && n.badgeText) {
        const bw = Math.max(76, n.badgeText.length * 11 + 20);
        body += `
          <rect x="${r.x + r.w - bw + 6}" y="${r.y - 10}" width="${bw}" height="22" rx="11" fill="#dc2626" stroke="#ffffff" stroke-width="2"/>
          <text x="${r.x + r.w - bw/2 + 6}" y="${r.y + 5}" text-anchor="middle" font-family="PingFang SC, Microsoft YaHei, sans-serif" font-size="10.5" font-weight="800" fill="#ffffff">${escapeHtml(n.badgeText)}</text>
        `;
      }
    });

    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;
  }

  function exportSelfContainedHtml() {
    state.version = (state.version || 1) + 1;
    state.savedAt = Date.now();
    persistState();

    const clone = document.documentElement.cloneNode(true);
    ['zonesLayer', 'zoneHeadersLayer', 'edgesSvg', 'nodesLayer', 'inspectorBody', 'modalFooter', 'viewTabsWrap', 'presentDock'].forEach(id => {
      const el = clone.querySelector('#' + id);
      if (el) el.innerHTML = '';
    });
    const stageEl = clone.querySelector('#stage');
    if (stageEl) stageEl.removeAttribute('style');
    const bodyEl = clone.querySelector('body');
    if (bodyEl) bodyEl.classList.remove('presenting');
    ['modalBackdrop', 'exportMenu'].forEach(id => { const el = clone.querySelector('#' + id); if (el) el.classList.remove('open'); });
    ['toast', 'presentHint'].forEach(id => { const el = clone.querySelector('#' + id); if (el) el.classList.remove('show'); });
    const pd = clone.querySelector('#presentDock');
    if (pd) pd.classList.remove('revealed');
    ['connectBanner', 'emptyGuide'].forEach(id => { const el = clone.querySelector('#' + id); if (el) el.classList.remove('visible'); });

    let embedEl = clone.querySelector('#embeddedState');
    if (!embedEl) {
      embedEl = document.createElement('script');
      embedEl.id = 'embeddedState';
      embedEl.type = 'application/json';
      clone.querySelector('head').appendChild(embedEl);
    }
    embedEl.textContent = JSON.stringify(state).replace(/<\//g, '<\\/');

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
    const safeTitle = (state.meta.title || 'flow-canvas').replace(/[\\/:*?"<>|\s]+/g, '-');
    downloadFile(`${safeTitle}-v${state.version}-${stamp}.html`, '<!DOCTYPE html>\n' + clone.outerHTML, 'text/html;charset=utf-8');
    showToast(`已保存独立新版 HTML（v${state.version}）`);
  }

  function exportSvgFile() {
    const svg = buildStandaloneSvg(currentView());
    const safeTitle = (state.meta.title || 'flow-canvas').replace(/[\\/:*?"<>|\s]+/g, '-');
    downloadFile(`${safeTitle}.svg`, svg, 'image/svg+xml;charset=utf-8');
    showToast('已导出高清 SVG 矢量图');
  }

  /* ======================== MODALS ======================== */
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalSubtitle = document.getElementById('modalSubtitle');
  const modalCode = document.getElementById('modalCode');
  const modalFooter = document.getElementById('modalFooter');

  function openModal(title, subtitle, code, buttonsHtml, readOnly = false) {
    modalTitle.textContent = title;
    modalSubtitle.textContent = subtitle;
    modalCode.value = code;
    modalCode.readOnly = readOnly;
    modalFooter.innerHTML = buttonsHtml;
    modalBackdrop.classList.add('open');
  }
  function closeModal() { modalBackdrop.classList.remove('open'); }
  document.getElementById('btnCloseModal').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });

  function openMarkdownExport() {
    const md = generateMarkdown();
    openModal(
      '导出 Markdown 流程文档 (.md)',
      '包含所有视图的 Mermaid 流程图代码、分区说明、业务节点详情表与流转关系，可直接粘贴至飞书文档、Notion 或知识库。',
      md,
      `<button class="btn" id="mDownloadMd">下载 .md 文件</button>
       <button class="btn btn-primary" id="mCopyMd">一键复制 Markdown</button>`,
      true
    );
    document.getElementById('mCopyMd').addEventListener('click', () => copyText(modalCode.value, '已复制 Markdown 文档'));
    document.getElementById('mDownloadMd').addEventListener('click', () => {
      const safeTitle = (state.meta.title || 'flow-canvas').replace(/[\\/:*?"<>|\s]+/g, '-');
      downloadFile(`${safeTitle}.md`, modalCode.value, 'text/markdown;charset=utf-8');
    });
  }

  function openMermaidExport() {
    const mmd = generateMermaid(currentView());
    openModal(
      '导出 Mermaid 流程图源码 (.mmd)',
      '对应当前视图。在飞书文档输入 /mermaid 即可粘贴渲染。',
      mmd,
      `<button class="btn" id="mDownloadMmd">下载 .mmd 文件</button>
       <button class="btn btn-primary" id="mCopyMmd">一键复制代码</button>`,
      true
    );
    document.getElementById('mCopyMmd').addEventListener('click', () => copyText(modalCode.value, '已复制 Mermaid 源码'));
    document.getElementById('mDownloadMmd').addEventListener('click', () => {
      downloadFile(`flowchart-${currentView().id}.mmd`, modalCode.value, 'text/plain;charset=utf-8');
    });
  }

  function openJsonModal() {
    openModal(
      'JSON 数据存档 / 导入',
      '可下载纯数据备份，或直接上传/粘贴任意 AI 按本画板规范生成的 JSON 数据进行一键渲染。',
      JSON.stringify(state, null, 2),
      `<button class="btn" id="mUploadJson">📂 选择 .json 文件</button>
       <button class="btn" id="mDownloadJson">下载 .json</button>
       <button class="btn" id="mCopyJson">复制 JSON</button>
       <button class="btn btn-primary" id="mImportJson">应用导入</button>`,
      false
    );
    document.getElementById('mUploadJson').addEventListener('click', () => jsonFileInput.click());
    document.getElementById('mDownloadJson').addEventListener('click', () => {
      const safeTitle = (state.meta.title || 'flow-canvas').replace(/[\\/:*?"<>|\s]+/g, '-');
      downloadFile(`${safeTitle}.json`, modalCode.value, 'application/json;charset=utf-8');
    });
    document.getElementById('mCopyJson').addEventListener('click', () => copyText(modalCode.value, '已复制 JSON'));
    document.getElementById('mImportJson').addEventListener('click', () => applyJsonText(modalCode.value));
  }

  function applyJsonText(txt) {
    try {
      const parsed = normalizeState(JSON.parse(txt));
      if (!parsed) throw new Error('缺少有效的 views 数组');
      pushHistory();
      state = parsed;
      selectedType = null; selectedId = null;
      persistState(); renderAll(); fitToViewport(); closeModal();
      showToast('已成功导入 JSON 画板数据');
    } catch (err) {
      alert('JSON 格式有误：' + err.message);
    }
  }

  jsonFileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      modalCode.value = String(reader.result || '');
      applyJsonText(modalCode.value);
      jsonFileInput.value = '';
    };
    reader.readAsText(file, 'utf-8');
  });

  async function copyText(str, msg) {
    try { await navigator.clipboard.writeText(str); showToast(msg); }
    catch { modalCode.select(); document.execCommand('copy'); showToast(msg); }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  /* ======================== TOOLBAR & KEYBOARD WIRING ======================== */
  docTitleEl.addEventListener('blur', () => {
    const next = docTitleEl.textContent.trim() || '交互式流程画板';
    if (next !== state.meta.title) { pushHistory(); state.meta.title = next; persistState(); document.title = next; }
  });
  docSubEl.addEventListener('blur', () => {
    const next = docSubEl.textContent.trim();
    if (next !== state.meta.subtitle) { pushHistory(); state.meta.subtitle = next; persistState(); }
  });

  document.getElementById('btnAddNode').addEventListener('click', () => {
    const r = viewport.getBoundingClientRect();
    addNodeAt((r.width / 2 - panX) / scale - 125, (r.height / 2 - panY) / scale - 39);
  });
  document.getElementById('btnEmptyAddNode').addEventListener('click', () => {
    const r = viewport.getBoundingClientRect();
    addNodeAt((r.width / 2 - panX) / scale - 125, (r.height / 2 - panY) / scale - 39);
  });
  document.getElementById('btnAddZone').addEventListener('click', addZoneCenter);
  document.getElementById('btnEmptyAddZone').addEventListener('click', addZoneCenter);
  document.getElementById('btnEmptyImportJson').addEventListener('click', openJsonModal);
  btnConnectMode.addEventListener('click', () => setConnectMode(!connectMode));
  document.getElementById('btnExitConnect').addEventListener('click', () => setConnectMode(false));
  btnUndo.addEventListener('click', undo);
  btnRedo.addEventListener('click', redo);
  btnCloseSelect.addEventListener('click', () => {
    selectedType = null; selectedId = null;
    renderZones(); renderNodes(); renderEdges(); renderInspector();
  });

  document.getElementById('btnZoomIn').addEventListener('click', () => { scale = Math.min(2.6, scale * 1.15); applyTransform(); });
  document.getElementById('btnZoomOut').addEventListener('click', () => { scale = Math.max(0.25, scale / 1.15); applyTransform(); });
  document.getElementById('btnFit').addEventListener('click', fitToViewport);
  document.getElementById('btnClearView').addEventListener('click', () => {
    const v = currentView();
    if (!v.nodes.length && !v.zones.length) return;
    if (!confirm(`确定清空当前视图「${v.name}」中的所有节点、连线和区域吗？`)) return;
    pushHistory();
    v.nodes = []; v.edges = []; v.zones = []; v.groups = [];
    selectedType = null; selectedId = null;
    persistState(); renderAll();
  });

  document.getElementById('btnPresent').addEventListener('click', enterPresentation);

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.isContentEditable);

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!presenting) exportSelfContainedHtml();
      return;
    }
    if (e.key === 'Escape') {
      if (presenting) exitPresentation();
      else if (connectMode) setConnectMode(false);
      else if (modalBackdrop.classList.contains('open')) closeModal();
      else closeExportMenu();
      return;
    }
    if (typing) return;

    if (presenting) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); stepPresentView(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); stepPresentView(-1); }
      else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); switchPresentView(Number(e.key) - 1); }
      else if (e.key === '0' || e.key.toLowerCase() === 'r') { e.preventDefault(); fitToViewport(); }
      else if (e.key === '=' || e.key === '+') { e.preventDefault(); scale = Math.min(2.6, scale * 1.15); applyTransform(); }
      else if (e.key === '-') { e.preventDefault(); scale = Math.max(0.25, scale / 1.15); applyTransform(); }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (e.key === '0') {
      fitToViewport();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedType && selectedId) {
      const view = currentView();
      pushHistory();
      if (selectedType === 'node') {
        view.nodes = view.nodes.filter(n => n.id !== selectedId);
        view.edges = view.edges.filter(ed => ed.from !== selectedId && ed.to !== selectedId);
      } else if (selectedType === 'edge') {
        view.edges = view.edges.filter(ed => ed.id !== selectedId);
      } else if (selectedType === 'zone') {
        view.zones = view.zones.filter(z => z.id !== selectedId);
      }
      selectedType = null; selectedId = null;
      persistState(); renderAll();
    }
  });

  window.addEventListener('resize', () => { if (presenting) fitToViewport(); });

  /* ======================== BOOT ======================== */
  renderAll();
  setTimeout(fitToViewport, 40);
})();
