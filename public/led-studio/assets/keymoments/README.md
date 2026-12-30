# Keymoment & Performance Assets (`assets/keymoments/`)

Thư mục chờ mở rộng cho **Biểu diễn & Keymoment** (hỗ trợ liên kết đồng bộ Mapping LED, Ánh sáng, Laser, Cơ khí và SFX).

## Cấu trúc thư mục con
- `led-mapping/` — Mẫu Keymoment màn LED tách/nâng, Kinetic LED, 3D Projection Mapping, LED sàn/vòm.
- `rituals/` — Bộ nghi thức & kích hoạt (bục bấm nút, quả cầu, mở cổng Reveal, hologram…).
- `kinetics/` — Cơ khí sân khấu (sàn xoay, tời nâng logo, màn kéo rơi…).
- `performances/` — Mẫu tiết mục biểu diễn & combo cao trào SFX.

## Quy ước nhập tài nguyên
1. Mọi file 3D (`.glb`) và ảnh tĩnh (`.webp`) mới phải dựng từ `D:/Dev/5.Design_mcp/<host>` và nhập qua `node scripts/import-design-mcp-asset.mjs` theo [ASSET_CONTRACT.md](../../docs/ASSET_CONTRACT.md).
2. Đăng ký thể loại Keymoment mới qua `window.STUDIO.keymoment37.registerType(...)` trong `js/modules/keymoment/`.
3. Màn LED thuộc Keymoment dùng liên kết `refs.ledSurfaceIds` trỏ tới `02 LED & VIDEO`; đèn/SFX dùng `refs.lightIds` / `refs.sfxIds`.

---

Drop-in folder for **Performance & Keymoment** assets (`led-mapping/`, `rituals/`, `kinetics/`, `performances/`). Register types via `window.STUDIO.keymoment37`.
