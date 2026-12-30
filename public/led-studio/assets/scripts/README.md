# Show Script & Experience Path Assets (`assets/scripts/`)

Thư mục chờ mở rộng cho **Kịch bản & Đường đi** (kịch bản phân cảnh lớn, đường đi trải nghiệm không gian tự do, biên đạo vũ đạo và camera tour).

## Cấu trúc thư mục con
- `rundowns/` — Mẫu kịch bản phân cảnh nhiều chương (Đón khách → Trải nghiệm → Sân khấu → Keymoment → Bế mạc).
- `paths/` — Mẫu đường đi trải nghiệm không gian & tuyến dẫn hướng tự do.
- `choreo-bvh/` — Thư viện chuyển động / vũ đạo `.bvh` (tương thích V19).
- `camera-tours/` — Mẫu hành trình Camera 3D (tương thích V35 Camera Path).

## Quy ước tích hợp
1. Đăng ký preset chương kịch bản hoặc đường đi mới qua `window.STUDIO.script37` trong `js/modules/script/`.
2. Không lưu API key hay dữ liệu nhạy cảm của khách hàng trong các file mẫu tại đây.

---

Drop-in folder for **Script, Choreography & Path** assets (`rundowns/`, `paths/`, `choreo-bvh/`, `camera-tours/`). Register presets via `window.STUDIO.script37`.
