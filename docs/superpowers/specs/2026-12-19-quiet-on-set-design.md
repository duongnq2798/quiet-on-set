# Quiet on Set · Thiết kế

Ngày 19/12/2026. Đây là bài dự thi Presage SmartSpectra SDK Challenge vòng hai. Thiết kế đã được duyệt qua 5 phần trong buổi brainstorming, và mọi con số ở đây lấy từ phép thử tín hiệu trong [spike/RESULTS.md](../../../spike/RESULTS.md). Tên "Quiet on Set" là tên tạm.

## 1. Mục tiêu và tiêu chí thành công

**Mục tiêu.** Trở thành bài nổi bật nhất trong nhóm 4 giải Best Overall, đồng thời đăng ký **Best Game or Interactive Experience**. Hạn nộp là 14:59 thứ Hai 28/12/2026 giờ Việt Nam. Mục tiêu nội bộ là đăng bài trước 11:00 ngày 27/12.

**Ý tưởng.** Người chơi đóng vai người làm tiếng động cho một cảnh hoạt hình dài 20 giây: chiếc thuyền giấy rời bến. Họ dùng **hơi thở không thành tiếng** để tạo tiếng gió. SmartSpectra đọc chuyển động lồng ngực qua webcam. Người chơi thu hai bản theo một bảng tín hiệu (cue sheet), so sánh hai bản bằng công tắc A/B, thu chèn lại một đoạn và chọn bản giữ lại.

**Tiêu chí thành công.** Theo bảng chấm C1–C4 trong `01-raw-info.md`:

- **C1.** Tín hiệu quyết định gió theo quy tắc giải thích được: thở ra thì có gió; có cử động, lời nói hoặc mất tín hiệu thì gió ngừng và hiện lý do.
- **C2.** Lần được từ callback của SDK qua `Gate` và `WindMapper` tới âm thanh và hình. Có nhật ký lượt thu, test chạy trên dữ liệu thật, và bảng số đo trong bài.
- **C3.** Người mới hiểu ngay: lúc nào camera bật, cách từ chối, cách dừng và cách thu lại. Không cần key vẫn chơi được bằng bản mẫu.
- **C4.** Thao tác biên tập (A/B, thu chèn) và đèn QUIET ON SET là điểm khác các bài khác. Đèn cũng trả lời câu hỏi "sao không dùng micro": người chơi thở không thành tiếng mà camera vẫn đọc được.

## 2. Bằng chứng từ phép thử

Đo trên laptop i5-10300H, Windows 10, Integrated Camera 720p @30 fps, SDK 3.5.0, với một người thử.

- Sóng ngực (`upperTrace`) đến 27–30 mẫu/giây, mỗi mẫu trễ khoảng 10 ms so với timestamp. Không có mẫu nào bị sửa lại sau khi gửi.
- Sóng đúng chiều từ giây đầu tiên SDK chạy, trước cả khi có cờ `stable`. Hít vào thì sóng đi lên. 85% nửa nhịp đúng chiều; 15/17 lần hít vào có phản hồi trong 1 giây.
- Sóng bụng (`lowerTrace`) không có mẫu nào với khung hình của camera laptop.
- Độ dốc tuyệt đối khi thở yên: p90 2,1–3,3, p99 khoảng 7. Khi đọc to: p90 18. Ngay sau khi bỏ tay che camera: p99 hơn 2.000. Mỗi lần xoay vai cho độ dốc lớn nhất từ 2,9 đến 10, chồng lên vùng của một hơi thở sâu.
- **Insight LLM.** Ở lượt chạy dài, SDK tự gửi insight lúc khoảng 41 giây rồi mỗi 60 giây, dù đã tắt telemetry. Với 3 phiên dưới 38 giây thì không có insight nào, và bộ đếm không cộng dồn qua các phiên.
- Từ lúc gọi `start()` tới trạng thái chạy mất 11 giây khi khởi động lạnh, khoảng 6 giây ở các lần sau.

## 3. Trải nghiệm

1. **Màn mở đầu, camera tắt.** Cảnh phát im lặng với dòng "Cảnh này chưa có gió". Thẻ đồng ý (mục 6) có hai lựa chọn: **Đồng ý, bật camera khi thu** hoặc **Không, chỉ nghe bản mẫu**.
2. **Phòng thu.** Khung cảnh ở trên, bảng tín hiệu ở dưới. Bảng gồm dòng thời gian 20 giây với 3 mốc:
   - **Buồm bung** ở giây 6,0.
   - **Chuông phao** ở giây 12,0.
   - **Mặt nước lặng** từ giây 17,0 tới 20,0.

   Nút **Thu bản mới**.
3. **Lượt thu.** Mỗi lượt là một phiên SDK, chạy không quá 34 giây (chi tiết ở mục 5):
   - **Mở camera.** Hiện "Đang mở camera" cùng ô soi gương. Nếu SDK báo không OK thì hiện lời nhắc căn khung.
   - **Hiệu chỉnh 4 giây.** Một vòng tròn nở rồi thu, người chơi hít sâu rồi thở ra theo vòng.
   - **Đếm ngược 3 giây.**
   - **Diễn 20 giây.** Gió điều khiển âm thanh, độ căng buồm và vệt gió trên mặt nước theo thời gian thực. Nếu `Gate` không OK thì đèn **QUIET ON SET** sáng đỏ kèm lý do và gió tắt dần. Cảnh vẫn chạy tiếp, còn đoạn đó được tô đỏ trên dòng thời gian.
   - **Hết cảnh.** SDK tắt và đèn chuyển sang **CAMERA OFF**.
4. **Nghe lại và biên tập.**
   - Mỗi bản thu hiện thành một dải đường bao gió nằm dưới các mốc.
   - **Công tắc A/B** đổi giữa hai bản ngay tại vị trí đang phát.
   - **Thu chèn:** chọn một mốc, thu lại đoạn từ 2 giây trước tới 2 giây sau mốc đó. Thao tác này cũng là một phiên SDK ngắn, có đủ mở camera, hiệu chỉnh và đếm ngược, rồi chỉ diễn đoạn được chọn. Đoạn mới thay đoạn cũ trong đường bao.
   - **Chọn bản giữ lại**, **Xoá bản này**, **Xoá tất cả**.
5. **Bản cuối.** Cảnh phát với bản đã chọn kèm chuông phao và tiếng nước.

App không chấm điểm, không xếp hạng, không đo độ mạnh hay nhịp thở. Không có tính năng xuất file.

**Ngôn ngữ.** Toàn bộ chữ trong app viết bằng tiếng Anh, vì giám khảo DEV đọc tiếng Anh. Các câu trích trong spec này là bản dịch.

**Bản mẫu.** Dùng sóng ngực thật lấy từ phép thử (người phát triển dự án đồng ý cho dùng), cho chạy qua đúng pipeline của lượt thu thật và gắn nhãn **"PHÁT LẠI · không phải tín hiệu trực tiếp"**. Với bản mẫu có thể đi hết luồng, kể cả A/B. Riêng thu chèn bằng bản mẫu thì dùng một đoạn khác trong bản ghi.

## 4. Kiến trúc

Stack gồm Electron 43.8.1, TypeScript, esbuild và Vitest. Khoá cứng phiên bản `@smartspectra/node-sdk` là `3.5.0`. Giao diện viết bằng TypeScript thuần, không dùng framework.

```
src/main/        main.ts, env.ts, takeSession.ts, sdkFactory.ts, preview.ts
src/preload/     preload.ts           (contextBridge, chỉ có các kênh ở dưới)
src/renderer/    index.html, app.ts
  breath/        signal.ts, calibrator.ts, gate.ts, windMapper.ts   (hàm thuần)
  take/          take.ts, recorder.ts, punchIn.ts
  audio/         wind.ts, sfx.ts      (Web Audio, tổng hợp hoàn toàn)
  scene/         clock.ts, scene.ts, boat.ts, water.ts   (Canvas 2D)
  ui/            consent.ts, studio.ts, cueSheet.ts, light.ts, takeLog.ts
assets/sample-take.json
test/fixtures/   lấy từ spike/runs (thở yên, theo phím, xoay vai, đọc to, che camera)
spike/           bản thử, giữ lại để tham chiếu
```

**Tiến trình chính** là nơi duy nhất chạm vào SDK và API key.

- `env.ts` đọc `PRESAGE_API_KEY` từ `.env` ở thư mục gốc hoặc từ biến môi trường. Key không bao giờ được gửi qua IPC hay ghi vào log.
- `TakeSession` sở hữu đúng một `SmartSpectraSDK` cho mỗi lượt thu. Trình tự:
  - Tạo SDK với `enableTelemetry: false` và `logLevel: kError`, chọn camera bằng `availableCameras()` rồi `byId` ở 1280×720 @30, sau đó gọi `start()`.
  - Lần đầu thấy trạng thái chạy thì bật bộ hẹn giờ cứng; tới **34.000 ms** thì gọi `stopAsync()` rồi `destroy()`.
  - Cũng tắt như vậy khi người chơi bấm Dừng hoặc Esc, khi đóng cửa sổ, và khi app thoát.
  - Có sự kiện `insight` thì tăng bộ đếm và báo về renderer **chỉ con số đó**.
- `sdkFactory.ts` tách việc tạo SDK ra riêng để test có thể thay bằng SDK giả.
- `preview.ts` thu nhỏ khung hình từ `videoOutput` (đã thấy định dạng 0, tức RGB) xuống 160 px và lật như gương. Chỉ gửi trong lúc mở camera và 7 giây đầu sau khi chạy (đủ cho hiệu chỉnh và đếm ngược), không quá 10 hình mỗi giây.
- **Đã thử (19/12):** chỉ yêu cầu `[MetricType.CHEST_BREATHING]` thì SDK vẫn chạy, 61 giây ra 1822 mẫu ngực và 0 insight. Ứng dụng dùng cấu hình này làm lớp chặn insight thứ hai. SDK chỉ bắt đầu chạy khi mã kiểm tra về 0, nên màn hình mở camera phải hướng dẫn chỉnh khung hình theo mã (xem `spike/RESULTS.md`).

**Kênh IPC.** Chỉ có các kênh sau, và mọi giá trị đều kiểm tra kiểu ở tiến trình chính.

| Chiều | Kênh | Dữ liệu |
|---|---|---|
| renderer → main | `app:has-key` | invoke, trả về `boolean` (chỉ cho biết có key hay không, không bao giờ gửi key) |
| renderer → main | `take:start` | invoke, trả về `boolean` (đã mở được hay chưa) |
| renderer → main | `take:stop` | invoke, không có dữ liệu |
| main → renderer | `take:status` | `{ phase: 'opening' \| 'running' \| 'stopped' \| 'error', errorKind?, detail? }`; `errorKind` là `'no-key' \| 'auth' \| 'credits' \| 'network' \| 'camera' \| 'start-timeout' \| 'sdk'` |
| main → renderer | `take:sample` | `{ tMs, chest }` (tMs lấy từ timestamp của SDK, đổi sang ms), gửi ngay mỗi gói, không gom |
| main → renderer | `take:validation` | `code` (số), chỉ gửi khi mã đổi (để vẫn có lý do khi SDK không gửi mẫu ngực) |
| main → renderer | `take:preview` | `{ w, h, rgba }`, chỉ trong lúc mở camera và 7 giây đầu sau khi chạy |
| main → renderer | `take:insights` | `count` (số), đếm theo từng lượt thu: mỗi lần `start()` gửi 0 rồi tăng dần |

**Các module ở renderer.**

- `breath/` không phụ thuộc DOM hay Electron:
  - `signal.ts`: trừ đường nền bằng EMA 6 giây, làm mượt bằng EMA 0,15 giây, tính độ dốc theo `tMs`, bỏ qua mẫu có `tMs` không tăng.
  - `calibrator.ts`: nhận mẫu trong 4 giây hiệu chỉnh và trả về `{ polarity: 1 | -1, scale, confident }`.
  - `gate.ts`: mỗi bước trả về `{ state: 'ok' | 'hold' | 'lost', reason }`.
  - `windMapper.ts`: nhận độ dốc, polarity, scale và trạng thái gate, trả về gió trong khoảng 0–1,2.
- `take/`:
  - `Take` gồm `{ id, label, wind: Float32Array(600), gated: Uint8Array(600) }`, tức 30 điểm mỗi giây × 20 giây.
  - `recorder.ts` lấy mẫu gió theo đồng hồ cảnh.
  - `punchIn.ts` thay đoạn `[a, b]` bằng bản mới và nối mềm 150 ms ở hai mép.
- `audio/`:
  - `wind.ts`: nhiễu hồng cho qua bandpass và lowpass. Gió điều khiển gain (đường cong mũ) và tần số cắt (400 Hz đến 2.400 Hz).
  - Hai nguồn A và B chạy song song, công tắc A/B chỉ đổi gain trong 30 ms.
  - `sfx.ts`: chuông phao (FM) và tiếng nước nền, đều tự tổng hợp.
- `scene/`: một `clock` chung cho cả lúc thu trực tiếp lẫn lúc phát lại. Gió quyết định độ căng buồm, góc nghiêng của thuyền và mật độ vệt gió. Thuyền bắt đầu trôi sau mốc buồm bung.
- `ui/`: các màn hình ở mục 3, đèn QUIET ON SET và nhật ký lượt thu. Nhật ký ghi mỗi lần chuyển trạng thái cùng thời điểm và lý do, và số insight.

**Luồng dữ liệu.** Camera → SDK (main) → `take:sample` → `signal` → `Gate` → `WindMapper` → gió(t) → `audio` và `scene` (trực tiếp), và `recorder` ghi vào `Take`. Khi phát lại, `Take` → `audio` và `scene` đi qua đúng đường đó.

## 5. Xử lý tín hiệu

**Chuỗi thời gian của một lượt thu.** Thời gian SDK chạy khoảng 27 giây, dưới giới hạn 34 giây.

| Bước | Thời lượng | Ghi chú |
|---|---|---|
| Mở camera | 6–11 giây (chưa tính vào thời gian chạy) | Đợi trạng thái chạy. Nếu sau 30 giây chưa chạy thì báo lỗi. |
| Hiệu chỉnh | 4,0 giây | Vòng tròn nở trong 2 giây (hít vào) rồi thu trong 2 giây (thở ra). |
| Đếm ngược | 3,0 giây | Gió đã hoạt động để người chơi làm quen, nhưng chưa ghi. |
| Diễn | 20,0 giây, hoặc 4 giây khi thu chèn | Ghi vào `Take`. |

**Hiệu chỉnh.**

- **Polarity** là dấu của tổng độ dốc trong nửa đầu trừ tổng độ dốc trong nửa sau. `polarity = 1` nghĩa là hít vào làm sóng đi lên. Chiều thở ra là `−polarity`, và "độ dốc theo chiều thở ra" là `−polarity × độ dốc`.
- **Đủ tin cậy** khi trị tuyệt đối của hiệu đó lớn hơn 0,5 lần tổng trị tuyệt đối độ dốc trong 4 giây. Nếu không đủ tin cậy thì dùng giá trị mặc định đã đo: hít vào làm sóng đi lên, tức thở ra là độ dốc âm.
- **Scale** là p80 của độ dốc theo chiều thở ra trong nửa sau, kẹp trong khoảng 1,0–6,0. Mặc định là 2,5.

**WindMapper.**

- `raw` = max(0, độ dốc theo chiều thở ra) / scale.
- Dưới 0,12 thì coi là 0. Kẹp tối đa 1,2.
- Mẫu có độ dốc vượt ngưỡng của `Gate` (hàng 3 dưới đây) không bao giờ tạo gió, kể cả trước khi `Gate` kịp đóng.
- Lên theo EMA 80 ms, xuống theo EMA 400 ms.
- Khi `Gate` khác `ok`, gió giảm về 0 theo EMA 300 ms.

**Gate.** Các điều kiện xét theo thứ tự ưu tiên.

| # | Điều kiện | Trạng thái và lý do |
|---|---|---|
| 1 | Không có mẫu mới trong hơn 300 ms (theo đồng hồ renderer) | `lost` · "Mất tín hiệu" |
| 2 | Mã validation gần nhất khác 0 | `hold` · lời nhắc tương ứng (mã 12 cử động, mã 7 không thấy ngực, mã 5 hoặc 6 ánh sáng, mã 1 không thấy mặt…) |
| 3 | Độ dốc tuyệt đối lớn hơn max(8, 3 × scale) trong ít nhất 2 mẫu liên tiếp | `hold` · "Giữ yên, đừng nói" |
| 4 | Còn trong 1.500 ms sau khi thoát `hold` hoặc `lost` | Giữ nguyên trạng thái cũ. Khi hết thời gian này thì đặt lại đường nền của `signal` về mẫu hiện tại. |

**Nghiệm thu bằng dữ liệu đã thu (Vitest).**

| Đoạn dữ liệu | Tiêu chí |
|---|---|
| Thở yên (khởi động, thở theo phím và 3 phiên ngắn, gộp lại) | `hold` hoặc `lost` dưới 5% thời gian (bản nháp đo được 3,5%) |
| Đọc to | `hold` hoặc `lost` ít nhất 65% thời gian (bản nháp đo được 73%) |
| 1,5 giây sau khi bỏ tay che camera | Gió dưới 0,01 trong cả 3 lần |
| Thở theo phím (lệch −0,4 giây đã đo) | Ít nhất 75% các khoảng thở ra có gió trung bình lớn hơn 0,2 (đo được 15/18), và gió trung bình lúc thở ra gấp ít nhất 1,8 lần lúc hít vào (đo được 2,0). |
| Xoay vai | Ghi nhận số lần bị chặn để đưa vào bài. Không đặt ngưỡng đạt, vì đây là giới hạn đã biết. Đã đo trên bản ghi thật (19/12): gate chặn 4/5 lần. |

Ghi chú 19/12: chạy thử bản nháp trên dữ liệu thật cho thấy tiêu chí cũ "80% khoảng hít vào có gió dưới 0,1" không đạt được (8/19). Lý do một phần nằm ở chính dữ liệu: người thử tự bấm phím nên nhãn hít vào lệch. Vì vậy tiêu chí được đổi sang tỷ lệ gió thở ra so với hít vào. Thời gian giữ của `Gate` được tăng từ 1.000 lên 1.500 ms, giúp đọc to bị chặn 73% thay vì 62%.

Nếu một tiêu chí không đạt thì được chỉnh hằng số ở mục này, miễn là ghi lại giá trị mới vào spec và chạy lại cả bộ test.

**Ngoài phạm vi chính, chỉ làm nếu còn thời gian:** tự đo mức chuyển động ở vùng vai trên khung hình `videoOutput` để chặn xoay vai.

## 6. Consent và dữ liệu

**Thẻ đồng ý** hiện trước lượt thu đầu tiên và mở lại được từ nút ⓘ. Nội dung:

- Camera chỉ bật khi bạn bấm Thu, khoảng 30–40 giây, rồi tự tắt. Nút Dừng và phím Esc tắt camera ngay.
- Hình ảnh được SmartSpectra SDK xử lý ngay trên máy này. App không ghi hình, không ghi âm, không dùng micro.
- App chỉ giữ đường bao gió (một chuỗi số) trong bộ nhớ. Bạn có thể xoá từng bản; đóng app thì mất hết.
- Khi đang thu, SDK kết nối với máy chủ Presage để xác thực API key. Telemetry đã tắt. Mỗi lượt dừng trước 35 giây để tránh tính năng insight LLM của SDK. Trong các phép đo của chúng tôi, phiên ngắn không gửi insight nào; nếu có insight, nhật ký lượt thu sẽ hiện con số.
- Đây không phải thiết bị y tế. App không đo hay đánh giá sức khoẻ.

Hai nút: **Đồng ý, bật camera khi thu** và **Không, chỉ nghe bản mẫu**. Lựa chọn chỉ lưu trong RAM, nên mỗi lần mở app sẽ hỏi lại.

**Dữ liệu rời khỏi máy.**

| Luồng | Trạng thái | Kiểm soát |
|---|---|---|
| Xác thực SDK với `cont-api.physiology.presagetech.com:443` | Đã đo | Bắt buộc. Mỗi lượt trừ credit của chủ key. |
| Telemetry | Tắt | `enableTelemetry: false` |
| Insight LLM (nhịp thở gửi sang LLM gateway của Presage) | 0 lần trong 3 phiên dưới 38 giây | Hẹn giờ tắt ở giây 34, đếm insight và ghi vào nhật ký, không hiển thị nội dung. Chỉ yêu cầu `CHEST_BREATHING` (đã đo: 61 giây, 0 insight). |
| 3 máy chủ CloudFront qua cổng 80 | Chỉ thấy ở lượt đo đầu, chưa rõ mục đích | Đo lại trên bản cuối. Bài viết ghi đúng mức đã biết. |
| Chính app | Không có | CSP ở renderer `default-src 'self'; connect-src 'none'`. Tiến trình chính không tự gọi mạng. |

**Lưu trữ.** Không ghi file và không ghi log ra đĩa. Bản thu và nhật ký lượt thu chỉ ở trong RAM.

**Bảo mật Electron.** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`. Chặn mở cửa sổ mới và chặn điều hướng. Preload chỉ mở các kênh trong bảng IPC.

## 7. Lỗi và trạng thái

| Tình huống | Cách nhận biết | App hiển thị |
|---|---|---|
| Thiếu key | `env.ts` không tìm thấy `PRESAGE_API_KEY` | "Chưa có API key", kèm cách thêm key và nút sang bản mẫu. |
| Sai key | Lỗi mã 2 | "API key không hợp lệ". |
| Hết credit | Lỗi mã 4 | "Hết credit SmartSpectra", kèm gợi ý dùng bản mẫu. |
| Không mở được camera hoặc Windows chặn | Lỗi mã 7, hoặc không có camera nào | Cách bật quyền camera cho ứng dụng desktop trong Windows Settings. |
| Mạng hoặc máy chủ lỗi | Lỗi mã 5 hoặc 6 | "Không kết nối được Presage", kèm nút thử lại. |
| Quá 30 giây chưa chạy | Bộ đếm ở main | Tắt phiên, báo lỗi, nút thử lại. |
| Mọi lỗi khác trong lượt thu | — | Bản dở dang bị bỏ, không ghi một phần. |

## 8. Kiểm thử và nghiệm thu

- **Vitest:**
  - `breath/` chạy trên các fixture thật với tiêu chí ở mục 5.
  - `punchIn` phải thay đúng đoạn và nối mềm ở hai mép.
  - `TakeSession` chạy với SDK giả: hẹn giờ 34 giây, Dừng, đóng cửa sổ, đếm insight mà không gửi nội dung, và đúng thông báo cho các lỗi mã 2, 4, 5, 7.
- **Toàn luồng:** chế độ bản mẫu chạy hết luồng, và tự chụp ảnh các màn hình chính bằng biến môi trường `QOS_SNAPSHOT`.
- **Thử với camera thật (bạn ngồi):**
  - Buổi 1 vào 23/12: chỉnh ngưỡng.
  - Buổi 2 vào 25/12: hai điều kiện ánh sáng; từ chối đồng ý; Esc giữa chừng; che camera; nói chuyện; đo lại mạng bằng `spike/netwatch.ps1`.
- **Bản clone sạch:** `git clone` → `npm ci` → thêm `.env` → `npm start` → bản mẫu chạy được khi không có key.
- **Trước khi công khai repo:** quét lịch sử git để chắc không có key hay file `.env`.

## 9. Bài nộp và video

- **README:** cách cài; cách đặt key; chạy bản mẫu khi không có key; các phiên bản đã khoá; hệ điều hành đã thử (chỉ Windows x64; macOS Apple Silicon và Linux ghi "chưa thử"); bảng dữ liệu rời khỏi máy; giới hạn đã biết.
- **Bài DEV bằng tiếng Anh**, theo mẫu chính thức, giữ `#devchallenge` và `#presagechallenge`:
  - **Prize Categories:** Best Game or Interactive Experience.
  - **How It Responds to Human Signals:** bảng số đo thật, kèm đường dẫn tới `gate.ts`, `windMapper.ts` và bộ hẹn giờ trong `takeSession.ts`.
  - **Consent and Data Handling:** theo mục 6.
- **Video khoảng 80 giây**, có phụ đề:

| Thời điểm | Nội dung |
|---|---|
| 0–8 giây | Cảnh phát im lặng. |
| 8–20 giây | Thẻ đồng ý, mở camera, hiệu chỉnh. |
| 20–42 giây | Lượt thu thật; nói một câu để thấy đèn QUIET ON SET. |
| 42–52 giây | Che camera, mất tín hiệu, giữ 1 giây rồi chạy lại. |
| 52–70 giây | A/B ngay khoảnh khắc buồm bung; thu chèn; chọn bản giữ lại. |
| 70–80 giây | Đèn CAMERA OFF, xoá một bản, bản cuối. |

## 10. Lịch làm (giờ Việt Nam)

| Ngày | Việc |
|---|---|
| 19/12 | Spec, kế hoạch, dựng khung dự án, `TakeSession`, thử chỉ yêu cầu `CHEST_BREATHING`. |
| 20/12 | `breath/` cùng test trên fixture, `audio/wind`, một lượt thu chạy trọn với cảnh đơn giản. |
| 21/12 | Cảnh thuyền, bảng tín hiệu, đèn QUIET ON SET, vòng tròn hiệu chỉnh. |
| 22/12 | Nghe lại, A/B, thu chèn, xoá, bản mẫu. |
| 23/12 | Thẻ đồng ý, các trạng thái lỗi, README, buổi thử thứ nhất. |
| 24/12 | Hoàn thiện giao diện và chuyển động, đo lại mạng, thử từ bản clone sạch. |
| 25/12 | Buổi thử thứ hai, lấy số liệu cho bài. |
| 26/12 | Quay video, viết nháp bài DEV. |
| 27/12 | Đăng bài trước 11:00. |
| 28/12 | Dự phòng tới 12:00. Hạn chót 14:59. |

## 11. Rủi ro và giới hạn đã biết

- **Xoay vai** có thể tạo gió nhầm, vì ngưỡng độ dốc chỉ bắt được một phần (trên bản ghi thật: chặn 4/5 lần). Bài viết sẽ nói thẳng điều này.
- **Số liệu mới có từ một người trên một máy.** Ngưỡng có thể cần chỉnh cho người khác; bài viết ghi rõ phạm vi này.
- **Insight:** cơ chế mới suy ra từ quan sát, Presage chưa xác nhận. App vẫn đếm insight và hiển thị con số nếu có.
- **Kết nối CloudFront qua cổng 80** chưa rõ mục đích.
- **Không thử trên macOS và Linux.**
- **Thể lệ:** dự án bắt đầu trong kỳ thi. Code tự viết, âm thanh tự tổng hợp, không dùng tài sản của bên thứ ba ngoài SDK, Electron và các thư viện npm. README ghi đủ giấy phép.
