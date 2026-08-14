# Changelog

All notable changes to this project will be documented in this file.

---

## [1.0.1] - 2025-07-10

### Fixed

- **两点距离工具 ESC 取消时第一个点标记未清除的问题** / **Distance tool: first-point pin not removed on ESC cancel**  
  点击第一个点后按 `Esc` 取消（或切换工具），地图上遗留的点 A 标记（pin entity）现在会被正确移除。同样地，在测量未完成时调用 `clearAll()` 也不会遗留该标记。  
  After clicking the first point and pressing `Esc` (or switching tools), the orphaned point-A pin entity is now correctly removed from the viewer. The `clearAll()` call no longer leaves behind incomplete measurement pins either.

---

## [1.0.0] - 2025-07-01

### Added

- 初始发布 / Initial release
- 坐标拾取工具（经纬度 + 高度 + 3D Tiles 模型本地坐标）/ Coordinate picking tool (lat/lon/height + model-local coords for 3D Tiles)
- 两点距离测量工具（支持跨 tileset，鼠标预览线）/ Two-point distance tool (cross-tileset, live preview line)
- 可拖拽浮动子面板 / Draggable floating sub-panel
- `cesium-ui` 通知卡片集成 / `cesium-ui` notification card integration
- `Esc` 取消当前工具 / `Esc` to cancel active tool
- 简体中文 / 英文双语 UI / Bilingual UI (Simplified Chinese / English)
