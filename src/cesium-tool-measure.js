/*!
 * @bimangle/cesium-tool-measure v1.0.1
 * Copyright 2017-2026 BimAngle. All rights reserved.
 * License: MIT
 */
'use strict';

/* global Cesium, CesiumUIMixin */

// ---------------------------------------------------------------------------
// CSS (inlined — injected once into <head>)
// ---------------------------------------------------------------------------
const CTM_CSS = `
.ba-ctm-panel {
  position: absolute;
  z-index: 1000;
  width: 140px;
  background: #1e1e2e;
  border: 1px solid #45475a;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0,0,0,0.5);
  display: none;
}
.ba-ctm-panel--visible {
  display: block;
}

.ba-ctm-panel-header {
  background: #2a2a3d;
  border-bottom: 1px solid #45475a;
  padding: 0 8px;
  height: 32px;
  display: flex;
  align-items: center;
  cursor: move;
  user-select: none;
  flex-shrink: 0;
}
.ba-ctm-panel-title {
  color: #cdd6f4;
  font-size: 13px;
  font-weight: 600;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ba-ctm-panel-close {
  background: none;
  border: none;
  color: #6c7086;
  font-size: 16px;
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
  flex-shrink: 0;
}
.ba-ctm-panel-close:hover { color: #cdd6f4; }

.ba-ctm-panel-tools {
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ba-ctm-tool-btn {
  width: 100%;
  height: 30px;
  background: #313244;
  border: 1px solid #45475a;
  border-radius: 4px;
  color: #cdd6f4;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 0 8px;
  gap: 6px;
  box-sizing: border-box;
  transition: background 0.15s, border-color 0.15s;
  user-select: none;
}
.ba-ctm-tool-btn:hover { background: #45475a; }
.ba-ctm-tool-btn--active {
  background: #313244;
  border-color: #89b4fa;
  color: #89b4fa;
}

.ba-ctm-panel-actions {
  padding: 4px;
  border-top: 1px solid #45475a;
}

.ba-ctm-action-btn {
  width: 100%;
  height: 28px;
  background: transparent;
  border: 1px solid #45475a;
  border-radius: 4px;
  color: #6c7086;
  font-size: 12px;
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 0 8px;
  gap: 6px;
  box-sizing: border-box;
  transition: background 0.15s, color 0.15s;
  user-select: none;
}
.ba-ctm-action-btn:hover { background: #313244; color: #cdd6f4; }

/* Notification content */
.ba-ctm-notify-content {
  font-size: 12px;
  color: #cdd6f4;
  line-height: 1.6;
  font-family: monospace;
}
.ba-ctm-notify-section-title {
  color: #89b4fa;
  font-size: 11px;
  margin-bottom: 2px;
}
.ba-ctm-notify-divider {
  border: none;
  border-top: 1px solid #45475a;
  margin: 5px 0;
}
.ba-ctm-notify-row {
  display: flex;
}
.ba-ctm-notify-label {
  width: 64px;
  text-align: right;
  flex-shrink: 0;
  color: #cdd6f4;
  padding-right: 6px;
}
.ba-ctm-notify-value {
  color: #89b4fa;
  flex: 1;
}
`;

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------
const _CTM_ZH = (function () {
    if (typeof navigator === 'undefined') return false;
    const lang = (navigator.language || navigator.userLanguage || '').toLowerCase();
    return lang.startsWith('zh');
})();

const _CTM_STRINGS = {
    zh: {
        panel_title:          '测量工具',
        tool_coord:           '拾取坐标',
        tool_distance:        '两点距离',
        clear_results:        '清除结果',
        toolbar_btn_title:    '测量工具',
        notify_coord_title:   '📍 坐标拾取结果',
        notify_distance_title:'📐 两点距离结果',
        world_coord:          '世界坐标',
        local_coord:          '本地坐标',
        latitude:             '纬度',
        longitude:            '经度',
        height:               '高程',
        distance:             '距离',
        point_a:              '点 A',
        point_b:              '点 B',
    },
    en: {
        panel_title:          'Measure',
        tool_coord:           'Pick Coordinate',
        tool_distance:        'Distance',
        clear_results:        'Clear Results',
        toolbar_btn_title:    'Measure Tools',
        notify_coord_title:   '📍 Coordinate Result',
        notify_distance_title:'📐 Distance Result',
        world_coord:          'World Coordinate',
        local_coord:          'Local Coordinate',
        latitude:             'Latitude',
        longitude:            'Longitude',
        height:               'Height',
        distance:             'Distance',
        point_a:              'Point A',
        point_b:              'Point B',
    },
};

function _ctmt(key) {
    return _CTM_ZH ? _CTM_STRINGS.zh[key] : _CTM_STRINGS.en[key];
}

// ---------------------------------------------------------------------------
// Tool states
// ---------------------------------------------------------------------------
const STATE_IDLE        = 'IDLE';
const STATE_PICK_COORD  = 'PICK_COORD';
const STATE_DISTANCE_P1 = 'DISTANCE_P1';
const STATE_DISTANCE_P2 = 'DISTANCE_P2';

// ---------------------------------------------------------------------------
// Coordinate picking helpers
// ---------------------------------------------------------------------------
function _pickWorldPos(viewer, windowPos) {
    // Try pickPosition first (works on 3D Tiles surfaces and globe)
    let worldPos = viewer.scene.pickPosition(windowPos);
    if (!Cesium.defined(worldPos)) {
        // Fallback to globe.pick for pure terrain/globe
        const ray = viewer.camera.getPickRay(windowPos);
        worldPos = viewer.scene.globe.pick(ray, viewer.scene);
    }
    return worldPos || null;
}

function _extractTileset(picked) {
    if (!picked) return null;
    if (picked instanceof Cesium.Cesium3DTileFeature) return picked.tileset;
    if (picked && picked.primitive instanceof Cesium.Cesium3DTileset) return picked.primitive;
    return null;
}

function _calcLocalPos(tileset, worldPos) {
    const transform        = tileset.root.transform;
    const inverseTransform = Cesium.Matrix4.inverse(transform, new Cesium.Matrix4());
    const localPos         = Cesium.Matrix4.multiplyByPoint(
        inverseTransform,
        worldPos,
        new Cesium.Cartesian3()
    );
    // Axis convention (consistent with show-click-info.js): N(Y)=y, E(X)=x, H(Z)=z
    return { n: localPos.y, e: localPos.x, h: localPos.z };
}

function _pickCoordResult(viewer, windowPos) {
    const worldPos = _pickWorldPos(viewer, windowPos);
    if (!worldPos) return null;

    const picked   = viewer.scene.pick(windowPos);
    const tileset  = _extractTileset(picked);
    const carto    = Cesium.Cartographic.fromCartesian(worldPos);

    return {
        worldPos,
        latitude:  Cesium.Math.toDegrees(carto.latitude),
        longitude: Cesium.Math.toDegrees(carto.longitude),
        height:    carto.height,
        tileset:   tileset || null,
        localPos:  tileset ? _calcLocalPos(tileset, worldPos) : null,
    };
}

// ---------------------------------------------------------------------------
// Number formatting helpers
// ---------------------------------------------------------------------------
function _fmt(n, decimals) {
    return n.toFixed(decimals);
}
function _fmtDeg(n) { return _fmt(n, 8) + '°'; }
function _fmtM(n)   { return _fmt(n, 4) + ' m'; }
function _fmtMShort(n) { return _fmt(n, 2) + ' m'; }

// ---------------------------------------------------------------------------
// Notification DOM builders
// ---------------------------------------------------------------------------
function _makeRow(label, value, container) {
    const row = document.createElement('div');
    row.className = 'ba-ctm-notify-row';

    const lbl = document.createElement('span');
    lbl.className   = 'ba-ctm-notify-label';
    lbl.textContent = label + ':';
    row.appendChild(lbl);

    const val = document.createElement('span');
    val.className   = 'ba-ctm-notify-value';
    val.textContent = value;
    row.appendChild(val);

    container.appendChild(row);
}

function _makeNotifyCoordContent(coordResult) {
    const wrap = document.createElement('div');
    wrap.className = 'ba-ctm-notify-content';

    const worldTitle = document.createElement('div');
    worldTitle.className   = 'ba-ctm-notify-section-title';
    worldTitle.textContent = _ctmt('world_coord');
    wrap.appendChild(worldTitle);

    _makeRow(_ctmt('latitude'),  _fmtDeg(coordResult.latitude),  wrap);
    _makeRow(_ctmt('longitude'), _fmtDeg(coordResult.longitude), wrap);
    _makeRow(_ctmt('height'),    _fmtM(coordResult.height),      wrap);

    if (coordResult.localPos) {
        const hr = document.createElement('hr');
        hr.className = 'ba-ctm-notify-divider';
        wrap.appendChild(hr);

        const localTitle = document.createElement('div');
        localTitle.className   = 'ba-ctm-notify-section-title';
        localTitle.textContent = _ctmt('local_coord');
        wrap.appendChild(localTitle);

        _makeRow('N(Y)', _fmtM(coordResult.localPos.n), wrap);
        _makeRow('E(X)', _fmtM(coordResult.localPos.e), wrap);
        _makeRow('H(Z)', _fmtM(coordResult.localPos.h), wrap);
    }

    return wrap;
}

function _makeNotifyDistanceContent(distM, pointA, pointB) {
    const wrap = document.createElement('div');
    wrap.className = 'ba-ctm-notify-content';

    _makeRow(_ctmt('distance'), _fmtMShort(distM), wrap);

    // Point A
    const hrA = document.createElement('hr');
    hrA.className = 'ba-ctm-notify-divider';
    wrap.appendChild(hrA);

    const titleA = document.createElement('div');
    titleA.className   = 'ba-ctm-notify-section-title';
    titleA.textContent = _ctmt('point_a');
    wrap.appendChild(titleA);

    _makeRow(_ctmt('latitude'),  _fmtDeg(pointA.latitude),  wrap);
    _makeRow(_ctmt('longitude'), _fmtDeg(pointA.longitude), wrap);
    _makeRow(_ctmt('height'),    _fmtMShort(pointA.height), wrap);

    if (pointA.localPos) {
        _makeRow('N(Y)', _fmtMShort(pointA.localPos.n), wrap);
        _makeRow('E(X)', _fmtMShort(pointA.localPos.e), wrap);
        _makeRow('H(Z)', _fmtMShort(pointA.localPos.h), wrap);
    }

    // Point B
    const hrB = document.createElement('hr');
    hrB.className = 'ba-ctm-notify-divider';
    wrap.appendChild(hrB);

    const titleB = document.createElement('div');
    titleB.className   = 'ba-ctm-notify-section-title';
    titleB.textContent = _ctmt('point_b');
    wrap.appendChild(titleB);

    _makeRow(_ctmt('latitude'),  _fmtDeg(pointB.latitude),  wrap);
    _makeRow(_ctmt('longitude'), _fmtDeg(pointB.longitude), wrap);
    _makeRow(_ctmt('height'),    _fmtMShort(pointB.height), wrap);

    if (pointB.localPos) {
        _makeRow('N(Y)', _fmtMShort(pointB.localPos.n), wrap);
        _makeRow('E(X)', _fmtMShort(pointB.localPos.e), wrap);
        _makeRow('H(Z)', _fmtMShort(pointB.localPos.h), wrap);
    }

    return wrap;
}

// ---------------------------------------------------------------------------
// MeasureRecord — groups entities + notification for one measurement
// ---------------------------------------------------------------------------
class MeasureRecord {
    constructor(type, entities, notification) {
        this.type         = type;          // 'coord' | 'distance'
        this.entities     = entities;      // Cesium.Entity[]
        this.notification = notification;  // NotificationHandle
    }

    remove(viewer) {
        for (const e of this.entities) viewer.entities.remove(e);
        if (this.notification) this.notification.close();
    }
}

// ---------------------------------------------------------------------------
// Entity factory helpers
// ---------------------------------------------------------------------------
const PIN_SVG = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="${color}"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`;

function _svgToDataUrl(svg) {
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function _addPinEntity(viewer, position, color) {
    return viewer.entities.add({
        position,
        billboard: {
            image:             _svgToDataUrl(PIN_SVG(color || '#89b4fa')),
            width:             24,
            height:            24,
            verticalOrigin:    Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
    });
}

function _addLabelEntity(viewer, position, text, pixelOffsetY) {
    return viewer.entities.add({
        position,
        label: {
            text,
            font:                    '12px monospace',
            fillColor:               Cesium.Color.fromCssColorString('#cdd6f4'),
            backgroundColor:         new Cesium.Color(0, 0, 0, 0.55),
            showBackground:          true,
            backgroundPadding:       new Cesium.Cartesian2(4, 3),
            pixelOffset:             new Cesium.Cartesian2(0, pixelOffsetY || 0),
            verticalOrigin:          Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
    });
}

function _addPolylineEntity(viewer, positions, dashed, width, alpha) {
    const color = Cesium.Color.fromCssColorString('#89b4fa').withAlpha(alpha != null ? alpha : 1.0);
    return viewer.entities.add({
        polyline: {
            positions,
            width,
            material: dashed
                ? new Cesium.PolylineDashMaterialProperty({ color })
                : color,
            depthFailMaterial: dashed
                ? new Cesium.PolylineDashMaterialProperty({ color: color.withAlpha(0.3) })
                : color.withAlpha(0.3),
            clampToGround: false,
        },
    });
}

function _coordLabelText(coordResult) {
    let t = `${_ctmt('latitude')}:  ${_fmtDeg(coordResult.latitude)}\n`;
    t    += `${_ctmt('longitude')}: ${_fmtDeg(coordResult.longitude)}\n`;
    t    += `${_ctmt('height')}:    ${_fmtM(coordResult.height)}`;
    return t;
}

// ---------------------------------------------------------------------------
// SubPanel — the floating tool sub-panel
// ---------------------------------------------------------------------------
class SubPanel {
    constructor(container, cesiumUI, toolMeasure) {
        this._container   = container;
        this._cesiumUI    = cesiumUI;
        this._toolMeasure = toolMeasure;
        this._panel       = null;
        this._coordBtn    = null;
        this._distBtn     = null;
        this._userMoved   = false;
        this._createDOM();
    }

    _createDOM() {
        const panel = document.createElement('div');
        panel.className = 'ba-ctm-panel';
        this._container.appendChild(panel);
        this._panel = panel;

        // Header
        const header = document.createElement('div');
        header.className = 'ba-ctm-panel-header';

        const title = document.createElement('span');
        title.className   = 'ba-ctm-panel-title';
        title.textContent = _ctmt('panel_title');
        header.appendChild(title);

        const closeBtn = document.createElement('button');
        closeBtn.className   = 'ba-ctm-panel-close';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => this.hide());
        header.appendChild(closeBtn);
        panel.appendChild(header);

        // Tool buttons
        const tools = document.createElement('div');
        tools.className = 'ba-ctm-panel-tools';

        this._coordBtn = this._makeToolBtn('📍', _ctmt('tool_coord'), () => {
            this._toolMeasure.activateCoordPick();
        });
        tools.appendChild(this._coordBtn);

        this._distBtn = this._makeToolBtn('📐', _ctmt('tool_distance'), () => {
            this._toolMeasure.activateDistance();
        });
        tools.appendChild(this._distBtn);

        panel.appendChild(tools);

        // Actions
        const actions = document.createElement('div');
        actions.className = 'ba-ctm-panel-actions';

        const clearBtn = document.createElement('button');
        clearBtn.className = 'ba-ctm-action-btn';
        clearBtn.innerHTML = '🗑 ' + _ctmt('clear_results');
        clearBtn.addEventListener('click', () => this._toolMeasure.clearAll());
        actions.appendChild(clearBtn);

        panel.appendChild(actions);

        // Setup drag
        this._setupDrag(header, panel);
    }

    _makeToolBtn(icon, label, onClick) {
        const btn = document.createElement('button');
        btn.className = 'ba-ctm-tool-btn';
        btn.innerHTML = icon + ' ' + label;
        btn.addEventListener('click', onClick);
        return btn;
    }

    _setupDrag(handle, panel) {
        let dragging = false, startX, startY, startLeft, startTop;
        const container = this._container;

        handle.addEventListener('mousedown', (e) => {
            dragging = true;
            this._userMoved = true;
            startX = e.clientX;
            startY = e.clientY;
            const rect = panel.getBoundingClientRect();
            const cRect = container.getBoundingClientRect();
            startLeft = rect.left - cRect.left;
            startTop  = rect.top  - cRect.top;
            e.preventDefault();
        });
        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            const cRect = container.getBoundingClientRect();
            let left = startLeft + dx;
            let top  = startTop  + dy;
            const pRect = panel.getBoundingClientRect();
            left = Math.max(0, Math.min(left, cRect.width  - pRect.width));
            top  = Math.max(0, Math.min(top,  cRect.height - pRect.height));
            panel.style.left = left + 'px';
            panel.style.top  = top  + 'px';
        });
        document.addEventListener('mouseup', () => { dragging = false; });
    }

    /**
     * Position panel next to the toolbar strip.
     */
    reposition() {
        const panel = this._panel;
        const stripRect = this._cesiumUI.getStripRect();
        const cRect     = this._container.getBoundingClientRect();

        if (this._cesiumUI.direction === 'vertical') {
            panel.style.top  = (stripRect.top  - cRect.top)  + 'px';
            panel.style.left = (stripRect.right - cRect.left + 6) + 'px';
        } else {
            panel.style.top  = (stripRect.bottom - cRect.top + 6)  + 'px';
            panel.style.left = (stripRect.left   - cRect.left)     + 'px';
        }
    }

    show() {
        if (!this._userMoved) {
            this.reposition();
        }
        const pos = this._cesiumUI.findFreePosition(
            parseFloat(this._panel.style.left) || 0,
            parseFloat(this._panel.style.top)  || 0,
            this._panel
        );
        this._panel.style.left = pos.left + 'px';
        this._panel.style.top  = pos.top  + 'px';
        this._panel.classList.add('ba-ctm-panel--visible');
        this._cesiumUI.registerPanel(this._panel);
    }

    hide() {
        this._panel.classList.remove('ba-ctm-panel--visible');
        this._cesiumUI.unregisterPanel(this._panel);
        // Deactivate current tool when panel is closed
        this._toolMeasure.deactivate();
        // Deactivate toolbar button
        this._toolMeasure._btnHandle && this._toolMeasure._btnHandle.setActive(false);
    }

    isVisible() {
        return this._panel.classList.contains('ba-ctm-panel--visible');
    }

    setToolActive(toolId) {
        if (this._coordBtn) {
            this._coordBtn.classList.toggle('ba-ctm-tool-btn--active', toolId === 'coord');
        }
        if (this._distBtn) {
            this._distBtn.classList.toggle('ba-ctm-tool-btn--active', toolId === 'distance');
        }
    }

    destroy() {
        if (this._panel && this._panel.parentNode) {
            this._panel.parentNode.removeChild(this._panel);
        }
    }
}

// ---------------------------------------------------------------------------
// ToolMeasure — main class
// ---------------------------------------------------------------------------
class ToolMeasure {
    constructor(viewer, options) {
        this._viewer   = viewer;
        this._opts     = options || {};
        this._state    = STATE_IDLE;
        this._records  = [];           // MeasureRecord[]
        this._handler  = null;         // ScreenSpaceEventHandler
        this._btnHandle = null;        // ButtonHandle from cesiumUI

        // Temporary preview entities (distance tool)
        this._previewLine  = null;
        this._previewLabel = null;

        // Distance tool: first point
        this._distP1 = null;   // { worldPos, latitude, longitude, height, localPos, tileset }

        this._subPanel = null;

        this._init();
    }

    _init() {
        _injectCTMCSS();

        const viewer = this._viewer;
        const cesiumUI = viewer.cesiumUI;

        // Register toolbar button
        this._btnHandle = cesiumUI.register({
            id:      'measure',
            icon:    '📐',
            title:   _ctmt('toolbar_btn_title'),
            onClick: () => this._onToolbarBtnClick(),
        });

        // Create sub-panel
        this._subPanel = new SubPanel(viewer.container, cesiumUI, this);

        // Create event handler
        this._handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

        this._handler.setInputAction(
            (e) => this._onLeftClick(e),
            Cesium.ScreenSpaceEventType.LEFT_CLICK
        );
        this._handler.setInputAction(
            (e) => this._onMouseMove(e),
            Cesium.ScreenSpaceEventType.MOUSE_MOVE
        );

        // Keyboard: Esc to cancel
        this._keydownBind = (e) => {
            if (e.key === 'Escape') this.deactivate();
        };
        document.addEventListener('keydown', this._keydownBind);
    }

    // ---- Public API --------------------------------------------------------

    get activeTool() {
        if (this._state === STATE_PICK_COORD)                        return 'coord';
        if (this._state === STATE_DISTANCE_P1 || this._state === STATE_DISTANCE_P2) return 'distance';
        return null;
    }

    activateCoordPick() {
        if (this._state === STATE_PICK_COORD) {
            this.deactivate();
            return;
        }
        this._cancelCurrentTool();
        this._setState(STATE_PICK_COORD);
    }

    activateDistance() {
        if (this._state === STATE_DISTANCE_P1 || this._state === STATE_DISTANCE_P2) {
            this.deactivate();
            return;
        }
        this._cancelCurrentTool();
        this._setState(STATE_DISTANCE_P1);
    }

    deactivate() {
        this._cancelCurrentTool();
        this._setState(STATE_IDLE);
    }

    clearAll() {
        for (const rec of this._records) rec.remove(this._viewer);
        this._records.length = 0;
    }

    destroy() {
        this.deactivate();
        this.clearAll();
        if (this._handler) {
            this._handler.destroy();
            this._handler = null;
        }
        if (this._keydownBind) {
            document.removeEventListener('keydown', this._keydownBind);
        }
        if (this._subPanel) this._subPanel.destroy();
        if (this._btnHandle) this._btnHandle.remove();
    }

    // ---- Private -----------------------------------------------------------

    _onToolbarBtnClick() {
        if (this._subPanel.isVisible()) {
            this._subPanel.hide();
            this._btnHandle.setActive(false);
        } else {
            this._subPanel.show();
            this._btnHandle.setActive(true);
        }
    }

    _setState(state) {
        this._state = state;

        // Cursor style
        const cursor = (state === STATE_IDLE) ? '' : 'crosshair';
        this._viewer.container.style.cursor = cursor;

        // Update sub-panel button highlights
        this._subPanel.setToolActive(this.activeTool);
    }

    _cancelCurrentTool() {
        // Remove preview entities
        this._clearPreview();
        // Remove the temporary point-A pin if it was placed but measurement not completed
        if (this._distP1 && this._distP1._pinEntity) {
            this._viewer.entities.remove(this._distP1._pinEntity);
        }
        this._distP1 = null;
    }

    _clearPreview() {
        if (this._previewLine) {
            this._viewer.entities.remove(this._previewLine);
            this._previewLine = null;
        }
        if (this._previewLabel) {
            this._viewer.entities.remove(this._previewLabel);
            this._previewLabel = null;
        }
    }

    _onLeftClick(event) {
        if (this._state === STATE_IDLE) return;

        if (this._state === STATE_PICK_COORD) {
            this._handleCoordPick(event.position);
        } else if (this._state === STATE_DISTANCE_P1) {
            this._handleDistanceP1(event.position);
        } else if (this._state === STATE_DISTANCE_P2) {
            this._handleDistanceP2(event.position);
        }
    }

    _onMouseMove(event) {
        if (this._state !== STATE_DISTANCE_P2) return;
        const worldPos = _pickWorldPos(this._viewer, event.endPosition);
        if (!worldPos) return;

        this._clearPreview();

        const p1 = this._distP1.worldPos;
        const dist = Cesium.Cartesian3.distance(p1, worldPos);

        // Preview polyline
        const positionsProperty = new Cesium.CallbackProperty(() => [p1, worldPos], false);
        this._previewLine = this._viewer.entities.add({
            polyline: {
                positions: positionsProperty,
                width:     1,
                material:  Cesium.Color.fromCssColorString('#89b4fa').withAlpha(0.6),
                depthFailMaterial: Cesium.Color.fromCssColorString('#89b4fa').withAlpha(0.2),
                clampToGround: false,
            },
        });

        // Preview label at midpoint
        const mid = new Cesium.Cartesian3(
            (p1.x + worldPos.x) / 2,
            (p1.y + worldPos.y) / 2,
            (p1.z + worldPos.z) / 2
        );
        this._previewLabel = _addLabelEntity(this._viewer, mid, _fmtMShort(dist), 0);
    }

    _handleCoordPick(windowPos) {
        const result = _pickCoordResult(this._viewer, windowPos);
        if (!result) return;

        const pin   = _addPinEntity(this._viewer, result.worldPos, '#89b4fa');
        const label = _addLabelEntity(this._viewer, result.worldPos, _coordLabelText(result), -30);

        const notif = this._viewer.cesiumUI.notify({
            title:   _ctmt('notify_coord_title'),
            content: _makeNotifyCoordContent(result),
        });

        this._records.push(new MeasureRecord('coord', [pin, label], notif));
        this._setState(STATE_IDLE);
    }

    _handleDistanceP1(windowPos) {
        const result = _pickCoordResult(this._viewer, windowPos);
        if (!result) return;

        this._distP1 = result;

        // Pin for point A
        const pinA = _addPinEntity(this._viewer, result.worldPos, '#89b4fa');
        // Store pinA temporarily (will be moved to final record)
        this._distP1._pinEntity = pinA;

        this._setState(STATE_DISTANCE_P2);
    }

    _handleDistanceP2(windowPos) {
        const resultB = _pickCoordResult(this._viewer, windowPos);
        if (!resultB) return;

        const resultA = this._distP1;
        const dist    = Cesium.Cartesian3.distance(resultA.worldPos, resultB.worldPos);

        this._clearPreview();

        const pinA = resultA._pinEntity;
        const pinB = _addPinEntity(this._viewer, resultB.worldPos, '#a6e3a1');

        // Permanent polyline
        const line = _addPolylineEntity(this._viewer, [resultA.worldPos, resultB.worldPos], false, 2, 1.0);

        // Label at midpoint
        const mid = new Cesium.Cartesian3(
            (resultA.worldPos.x + resultB.worldPos.x) / 2,
            (resultA.worldPos.y + resultB.worldPos.y) / 2,
            (resultA.worldPos.z + resultB.worldPos.z) / 2
        );
        const lbl = _addLabelEntity(this._viewer, mid, _fmtMShort(dist), 0);

        const notif = this._viewer.cesiumUI.notify({
            title:   _ctmt('notify_distance_title'),
            content: _makeNotifyDistanceContent(dist, resultA, resultB),
        });

        this._records.push(new MeasureRecord('distance', [pinA, pinB, line, lbl], notif));
        this._distP1 = null;
        this._setState(STATE_IDLE);
    }
}

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------
function _injectCTMCSS() {
    const id = 'ba-ctm-styles';
    if (document.getElementById(id)) return;
    const style = document.createElement('style');
    style.id          = id;
    style.textContent = CTM_CSS;
    document.head.appendChild(style);
}

// ---------------------------------------------------------------------------
// ToolMeasureMixin — idempotent entry point
// ---------------------------------------------------------------------------
function ToolMeasureMixin(viewer, options) {
    if (viewer.hasOwnProperty('toolMeasure')) return;

    const opts = options || {};

    // Ensure cesiumUI exists
    CesiumUIMixin(viewer, opts.uiOptions);

    const tool = new ToolMeasure(viewer, opts);
    Object.defineProperty(viewer, 'toolMeasure', { get: () => tool });
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------
if (typeof window !== 'undefined') {
    window.ToolMeasure      = ToolMeasure;
    window.ToolMeasureMixin = ToolMeasureMixin;
}

export { ToolMeasure, ToolMeasureMixin };
