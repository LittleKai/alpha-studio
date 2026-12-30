# Event Space Assets (`assets/event-space/`)

Thư mục chờ mở rộng cho **Không gian sự kiện** (tách biệt với `assets/pilot/` để không ảnh hưởng dữ liệu cũ).

## Cấu trúc thư mục con
- `zones/` — Mẫu mặt bằng / bố cục phân khu (Check-in, Sảnh đón, Expo/Booth, Khu trải nghiệm, VIP, Ngoài trời).
- `equipment/` — Mô hình 3D thiết bị sự kiện mở rộng (`.glb` + thumbnail `.webp`).
- `crowd-flow/` — Dữ liệu mẫu tuyến di chuyển & phân bổ dòng người theo kiến trúc.

## Quy ước nhập tài nguyên
1. Mọi file 3D (`.glb`) và ảnh tĩnh (`.webp`) mới phải dựng từ `D:/Dev/5.Design_mcp/<host>` (`.pjs/<project>/` đạt `BUILD_OK`).
2. Nhập một chiều bằng `node scripts/import-design-mcp-asset.mjs` theo [ASSET_CONTRACT.md](../../docs/ASSET_CONTRACT.md).
3. Đăng ký loại phân khu / thiết bị / luồng khách mới qua `window.STUDIO.eventSpace37` trong `js/modules/event-space/`.

---

Drop-in folder for **Event Space** assets (`zones/`, `equipment/`, `crowd-flow/`). All `.glb`/`.webp` assets must follow `docs/ASSET_CONTRACT.md` and register via `window.STUDIO.eventSpace37`.
