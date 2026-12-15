# Bản Thiết Kế: Kho Prompt & Cách Làm Cá Nhân (GitHub Pages + Antigravity Skill)

## 1. Mục tiêu & Lý do
Xây dựng một trang web cá nhân chạy online **miễn phí 100% trọn đời** để Duy lưu trữ và tra cứu lại các **prompt** cùng **cách làm / quy trình (workflow)** trên cả máy tính lẫn điện thoại:
- **Không đăng nhập, không tên miền riêng:** Truy cập ngay qua đường link mặc định của GitHub Pages (`https://duy-pon7.github.io/prompt-playbook/`).
- **An toàn ở chế độ chỉ đọc trên web:** Người truy cập web chỉ có thể xem, tìm kiếm, lọc, mở rộng và copy prompt — không có nút sửa/xóa nên người lạ lỡ có link cũng không thể phá dữ liệu.
- **Tích hợp chặt với Antigravity trên toàn máy:** Cài sẵn một Global Skill để ở *bất kỳ cuộc trò chuyện nào* trong Antigravity (kể cả không mở thư mục dự án), Duy chỉ cần nói *"thêm cái này vào web"* hay *"đọc các prompt/cách làm đã lưu trên web"* là Antigravity tự biết chỗ đọc, thêm/sửa hợp lệ và đẩy lên online.

## 2. Phạm vi, Không làm & Rủi ro cần tránh
### Cần đạt (Goals)
- Trang web tĩnh chạy miễn phí trên GitHub Pages từ tài khoản `Duy-Pon7` đã đăng nhập sẵn.
- Giao diện trung thành với phong cách `https://cartoon-show-site.vercel.app/` nhưng **đổi màu chủ đạo sang cam nổi bật (`#ff7a1a`) thay cho màu vàng**: nền đen thuần (`#000000`), điểm nhấn cam rực (`#ff7a1a`), viền mảnh `1px`, thẻ bo tròn `12px`, font `Montserrat` + `Manrope` (hỗ trợ đầy đủ tiếng Việt), đánh số mục lớn màu cam (`01`, `02`, ...), thẻ prompt thu gọn tự động kèm nút `Copy prompt` màu cam + thông báo toast nổi, mục lục dính cố định bên phải trên máy tính và thanh pill cuộn ngang trên điện thoại.
- Tìm kiếm tức thì (client-side) theo tiêu đề, tóm tắt, nội dung prompt, bước làm và tag; lọc nhanh theo loại (`Tất cả`, `Prompt`, `Cách làm`) và danh mục (`category`).
- Dữ liệu tập trung trong 1 file JSON chuẩn (`data/playbook.json`) được đọc/ghi/kiểm tra hợp lệ qua công cụ CLI Node.js không phụ thuộc thư viện ngoài (`scripts/playbook.mjs`).
- Tự động quét chặn bí mật (API key, token, private key) trong `playbook.mjs` trước khi lưu/đẩy lên repo công khai.
- Global Antigravity Skill cài tại thư mục đã xác minh trên máy (`C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md`).
- Có sẵn 2–3 mục mẫu hữu ích (bao gồm hướng dẫn cách ra lệnh cho Antigravity thêm/đọc bài) để web đẹp và dùng được ngay khi vừa mở.

### Không làm (Non-Goals)
- Không làm đăng ký/đăng nhập, không dùng server backend hay cơ sở dữ liệu trả phí.
- Không có form thêm/sửa/xóa trực tiếp trên giao diện trình duyệt.
- Không gắn tên miền riêng.
- Không dùng bộ build nặng (React/Vite/Next.js) để tránh lỗi build mỗi lần Antigravity cập nhật dữ liệu.

### Rủi ro cần tránh (Anti-Goals)
- Phát sinh bất kỳ chi phí hay yêu cầu thẻ thanh toán nào.
- Đẩy nhầm file JSON hỏng làm trắng trang web.
- Trình duyệt lưu cache cũ khiến vừa đẩy prompt mới mà tải lại vẫn chưa thấy.
- Antigravity ở cuộc chat mới không tự nhận diện được skill quản lý web.
- Vô tình đẩy API key / mật khẩu cá nhân lên kho GitHub Public.

## 3. Các phương án đã cân nhắc
1. **GitHub Pages + HTML/CSS/JS tĩnh + JSON + Global Antigravity Skill *(Duy đã chọn)***
   - *Cách vận hành:* Kho mã nguồn cục bộ tại `C:\Users\Duy\.gemini\antigravity\scratch\prompt-playbook` đồng bộ với repo Public `Duy-Pon7/prompt-playbook`. GitHub Pages phục vụ trực tiếp từ nhánh `main`. Antigravity cập nhật `data/playbook.json` qua CLI rồi `git push` — web tự cập nhật sau ~30 giây và giữ đủ lịch sử Git.
   - *Đánh đổi:* Repo phải để Public trên gói GitHub miễn phí (ai vào profile GitHub cũng xem được, nhưng không sửa/xóa được). Bù lại miễn phí tuyệt đối, không cần đăng nhập thêm tài khoản nào và không cần bước build phức tạp.
2. **Firebase Hosting (gói Spark miễn phí) + Repo Private**
   - *Cách vận hành:* Giữ mã nguồn kín và đẩy lên `*.web.app` qua `firebase deploy`.
   - *Đánh đổi:* Kín đáo hơn nhưng phải tạo thêm dự án Firebase, kiểm tra phiên đăng nhập và deploy chậm hơn `git push`. Duy không chọn hướng này.

## 4. Kiến trúc & Thành phần chi tiết

### 4.1 Cấu trúc thư mục (`C:\Users\Duy\.gemini\antigravity\scratch\prompt-playbook`)
```text
prompt-playbook/
├── index.html              # Khung HTML ngữ nghĩa, tải Google Fonts (Montserrat & Manrope)
├── styles.css              # Design tokens & layout responsive chuẩn phong cách tham khảo
├── app.js                  # Tải data/playbook.json, render UI, tìm kiếm/lọc, scroll-spy, copy/expand
├── data/
│   └── playbook.json       # Nguồn dữ liệu duy nhất cho thông tin trang, công cụ, prompt & cách làm
├── assets/                 # Ảnh minh họa / kết quả (nếu có) dùng cho các workflow
├── scripts/
│   ├── playbook.mjs        # CLI Node.js thuần: list, get, add, update, delete, validate, publish
│   └── dev.mjs             # Server HTTP cục bộ (Node thuần) để xem trước & kiểm thử
├── tests/
│   └── playbook.test.mjs   # Bộ test tự động bằng node:test cho schema, CLI và bộ quét secret
├── docs/
│   └── superpowers/specs/  # Lưu bản thiết kế này vào repo
└── .nojekyll               # Tắt Jekyll để GitHub Pages phục vụ file nguyên bản nhanh nhất
```

### 4.2 Thiết kế giao diện (Theo sát `cartoon-show-site.vercel.app`)
- **Bảng màu & Typography:**
  - Nền chính `--bg: #000000`, thẻ công cụ/thanh tìm kiếm `--panel: #111111`, thẻ prompt `--panel2: #181818`, khung ví dụ thực tế `--panel-ask: #131313`.
  - Viền mảnh `--line: #2a2a2a` (`1px solid`), hover chuyển viền sang cam `--accent: #ff7a1a`.
  - Chữ chính `#f3f3f3`, chữ nội dung `#d4d4d4`, chữ prompt `#e6e6e6`, nhãn phụ `#9c9c9c`.
  - Điểm nhấn chính `--accent: #ff7a1a` (hover `#ff9447`, chữ trên nền cam `#1a0a00`), nút liên kết công cụ tùy chọn dùng viền cam / sắc cam nhạt hài hòa (không dùng vàng).
  - Font: `Montserrat` (tiêu đề `700`/`800`) + `Manrope` (nội dung `400`–`800`), tải bộ ký tự `vietnamese` từ Google Fonts.
- **Bố cục & Tương tác:**
  - **Thanh đầu trang cố định (Sticky frosted bar):** Nền `rgba(0,0,0,0.86)` + `backdrop-filter: blur(10px)`, hiển thị avatar chữ cái tối giản + tên trang + tổng số mục đang lưu bên trái; nút viền mảnh mở GitHub repo bên phải.
  - **Hero + Thanh tìm kiếm & Bộ lọc:** Tiêu đề lớn 2 dòng (dòng 2 tô cam `#ff7a1a`), mô tả ngắn, ô tìm kiếm nhanh, cụm nút lọc loại (`Tất cả`, `Prompt`, `Cách làm`) và các nút lọc danh mục tự động sinh từ dữ liệu.
  - **Lưới công cụ hay dùng (tùy chọn):** Grid 2 cột (`1fr` trên mobile) giống khu vực *Tools I used* nếu `tools` có dữ liệu (tự ẩn khi đang tìm kiếm/lọc để tập trung vào kết quả).
  - **Bố cục 2 cột trên máy tính (`>= 1024px`):** Nội dung chính bên trái + **Mục lục dính bên phải (`250px`)** có đường ray `2px solid #2a2a2a`, đánh số cam `01`, `02`..., mục con thụt lề và vạch cam tự chạy theo vị trí cuộn trang. Dưới `1024px`, mục lục chuyển thành dải nút cuộn ngang ngay dưới thanh lọc.
  - **Thẻ nội dung (`.segment`) & Thẻ prompt (`.prompt-wrap`):**
    - Mỗi mục hiển thị số thứ tự lớn màu cam (`01`, `02`...), tiêu đề `h2`, nhãn loại (`PROMPT` / `CÁCH LÀM`), danh mục, tag, ngày cập nhật và nút `#` copy link trỏ thẳng tới mục đó.
    - Phần **Cách làm** (`steps`) hiển thị theo từng bước có nhãn nhỏ in hoa (`BƯỚC 1`, `BƯỚC 2`...) và ghi chú gạch đầu dòng.
    - Mỗi **Thẻ prompt** có nút cam bo tròn `Copy prompt` (bấm vào đổi thành viền cam `Đã copy` + hiện toast cam nổi ở đáy màn hình `"Đã copy prompt"`), và nút liên kết ngoài tùy chọn nếu có `actionLink`.
    - Nội dung prompt dài hơn `290px` tự động thu gọn kèm hiệu ứng mờ dần ở đáy và nút toàn chiều rộng `Xem toàn bộ prompt` / `Thu gọn`.
    - Nếu prompt có kèm `example`, hiển thị ngay dưới dạng khung `#131313` (giống khối *What I typed*) có kèm nút copy phụ.
    - Chống cache cũ: `app.js` tải `./data/playbook.json?v=<timestamp>` với `{ cache: 'no-store' }`.
    - An toàn XSS: Render toàn bộ chuỗi từ JSON bằng `textContent`, kiểm tra chặt giao thức URL (`https://`, `http://`, `#`, `./assets/`).

### 4.3 Cấu trúc dữ liệu chuẩn (`data/playbook.json`)
```json
{
  "version": 1,
  "site": {
    "brand": "Duy's Playbook",
    "heroLine1": "KHO PROMPT &",
    "heroLine2": "CÁCH LÀM CỦA DUY",
    "subtitle": "Tổng hợp prompt, quy trình và ghi chú cá nhân — tìm nhanh, copy gọn, cập nhật trực tiếp qua Antigravity.",
    "githubUrl": "https://github.com/Duy-Pon7/prompt-playbook",
    "footerNote": "Duy's Playbook · Cập nhật qua Antigravity"
  },
  "tools": [
    {
      "name": "Antigravity",
      "description": "Trợ lý AI dùng để thêm, sửa và tra cứu trực tiếp các mục trên trang này.",
      "linkLabel": "Xem hướng dẫn",
      "url": "#cach-dung-kho-prompt-voi-antigravity"
    }
  ],
  "entries": [
    {
      "id": "cach-dung-kho-prompt-voi-antigravity",
      "type": "workflow",
      "title": "Cách thêm & đọc dữ liệu trang này bằng Antigravity",
      "category": "Hệ thống",
      "tags": ["antigravity", "workflow", "huong-dan"],
      "summary": "Quy trình chuẩn để lưu prompt hoặc cách làm mới lên web ngay trong bất kỳ cuộc trò chuyện nào.",
      "pinned": true,
      "steps": [
        {
          "title": "Bước 1: Ra lệnh trong chat",
          "description": "Nhắn cho Antigravity: 'Thêm prompt/cách làm này vào web' hoặc 'Đọc các prompt đã lưu về chủ đề X'.",
          "notes": ["Không cần mở thư mục dự án, skill toàn cục tự kích hoạt."]
        }
      ],
      "prompts": [
        {
          "label": "Câu lệnh mẫu để lưu nhanh",
          "text": "Thêm đoạn prompt/cách làm vừa rồi vào trang web prompt của tôi, phân loại giúp tôi luôn nhé.",
          "example": {
            "label": "Ví dụ thực tế",
            "text": "Lưu lại prompt viết email phản hồi khách hàng ở trên vào mục Công việc giúp tôi."
          },
          "actionLink": {
            "label": "Mở công cụ",
            "url": "https://example.com"
          }
        }
      ],
      "images": [
        {
          "src": "./assets/demo.png",
          "alt": "Ảnh minh họa kết quả",
          "caption": "Kết quả sau khi áp dụng quy trình"
        }
      ],
      "createdAt": "2026-12-15",
      "updatedAt": "2026-12-15"
    }
  ]
}
```
Quy ước trường tùy chọn (đã chốt rõ ràng):
- `prompts[].actionLink` *(tùy chọn)*: Object `{ "label": string, "url": string }`, `url` chỉ chấp nhận `https://`, `http://`, hoặc `#`.
- `prompts[].example` *(tùy chọn)*: Object `{ "label"?: string, "text": string }` (mặc định nhãn `"Ví dụ thực tế"` nếu bỏ trống), hiển thị dưới thẻ prompt tương ứng và có nút copy riêng.
- `images[]` *(tùy chọn)*: Mảng `{ "src": string, "alt"?: string, "caption"?: string }`, `src` chỉ chấp nhận `https://`, `http://`, hoặc `./assets/...`; `alt` tự lấy `caption` hoặc `title` nếu thiếu.
- Mỗi entry bắt buộc có ít nhất 1 mục trong `prompts` hoặc 1 mục trong `steps`.

### 4.4 Công cụ CLI (`scripts/playbook.mjs`) & Bộ quét bí mật
Chạy bằng Node.js ESM thuần (0 thư viện ngoài):
- `list [--type prompt|workflow] [--category <cat>] [--tag <tag>] [--query <q>] [--json]`: In danh sách gọn để Antigravity quét nhanh dữ liệu đang có.
- `get <id> [--json]`: In toàn bộ nội dung 1 mục (tóm tắt, các bước, từng prompt và ví dụ đi kèm).
- `add --file <path> | --stdin [--allow-secrets]`: Kiểm tra schema + quét bí mật, tự tạo `id` không dấu (kebab-case, tự tránh trùng), tự điền `createdAt`/`updatedAt`, lưu JSON đẹp.
- `update <id> --file <path> | --stdin [--allow-secrets]`: Cập nhật từng phần hoặc toàn phần, nâng `updatedAt`, kiểm tra hợp lệ.
- `delete <id>`: Xóa mục theo `id`.
- `validate [--allow-secrets]`: Kiểm tra toàn bộ `data/playbook.json` (schema + URL an toàn + quét bí mật).
- `publish [message] [--allow-secrets]`: Chạy `validate` → `git pull --rebase` → `git add data/playbook.json assets/` → `git commit` → `git push origin main` và in link trực tuyến.
- **Bộ quét bí mật tích hợp *(quyết định của người thiết kế)*:** Tự động chặn các chuỗi có độ chắc chắn cao như GitHub token (`ghp_`, `gho_`, `github_pat_`), OpenAI/Stripe key (`sk-...`), Google API key (`AIza...`), AWS key (`AKIA...`), Slack token (`xox...`), và Private Key (`-----BEGIN ... PRIVATE KEY-----`) để tránh lộ lên repo công khai, đồng thời không báo nhầm với từ khóa bình thường như `API_KEY`. Có cờ `--allow-secrets` chỉ dùng khi người dùng xác nhận đó là ví dụ giả.

### 4.5 Global Antigravity Skill
- Đường dẫn cài đặt đã xác minh trực tiếp trên máy: `C:\Users\Duy\.agents\skills\personal-prompt-playbook\SKILL.md` (cùng thư mục mà Antigravity đang tự động quét và nạp skill toàn cục ngay cả khi không mở workspace).
- Khi Duy nhắc *"thêm vào web"*, *"lưu prompt/cách làm"*, *"đọc prompt đã lưu"* hoặc *"xem trên web có gì"*, skill hướng dẫn Antigravity:
  1. Đồng bộ repo `C:\Users\Duy\.gemini\antigravity\scratch\prompt-playbook` bằng `git pull --rebase`.
  2. Dùng `scripts/playbook.mjs list` / `get` để đọc dữ liệu sẵn có.
  3. Dùng `scripts/playbook.mjs add` / `update` / `delete` + `publish` để cập nhật hợp lệ và đẩy lên GitHub Pages.
  4. Không lưu bí mật/thông tin nhạy cảm; luôn trả về link trực tiếp `https://duy-pon7.github.io/prompt-playbook/#<id>` sau khi xuất bản.

## 5. Các quyết định mình đã tự chọn sẵn (bạn có thể đổi nếu muốn)
- **Tên kho & đường link mặc định:** `prompt-playbook` → `https://duy-pon7.github.io/prompt-playbook/`.
- **Tên hiển thị trên web:** `"Duy's Playbook"` / tiêu đề lớn `"KHO PROMPT & CÁCH LÀM CỦA DUY"` (sau này bảo Antigravity đổi lại trong 1 giây).
- **Thứ tự hiển thị:** Các mục được ghim (`pinned: true`) lên đầu, còn lại sắp theo ngày cập nhật mới nhất; số thứ tự vàng `01`, `02`, `03` tự động đánh theo danh sách đang hiển thị.
- **Kích hoạt GitHub Pages tự động:** Tạo repo và bật GitHub Pages bằng `gh` CLI luôn để bạn không phải vào cài đặt GitHub bấm thủ công.
- **Cài bộ quét bí mật tự động trong CLI:** Chặn các token/key thật trước khi đẩy lên repo Public để bạn yên tâm khi lưu prompt lập trình.
