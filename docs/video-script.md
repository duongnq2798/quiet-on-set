# Kịch bản video demo: Quiet on Set

Video dài khoảng 80 giây, phụ đề tiếng Anh, theo mục 9 của spec. Bạn đóng vai người thổi gió. Mình phụ trách dựng và phụ đề nếu bạn gửi file quay.

**Ban giám khảo cần thấy:**
- Tín hiệu thật làm app thay đổi: thở ra thì gió và buồm động; nói chuyện hoặc che camera thì đèn bật và gió dừng.
- App xin phép trước khi bật camera, và camera tắt khi hết lượt.
- Không có câu nào nghe như đo sức khoẻ.

**Chi phí:** 3 lần dùng camera thật (Take 1, Take 2 và một lần thu chèn), mỗi lần khoảng 1 credit, tổng khoảng 3 credit. Nếu phải quay lại thì cộng thêm. Phần tập dượt dùng bản mẫu nên không tốn credit.

---

## 1. Chuẩn bị (10 phút)

**Phòng và máy**
- Ngồi chỗ sáng, đèn chiếu từ phía trước mặt, không ngồi quay lưng ra cửa sổ.
- Nghiêng màn hình laptop về phía bạn cho tới khi camera thấy vai và nửa ngực trên. Nếu nghiêng ra sau, SDK sẽ đứng mãi ở "chest not visible".
- Mặc áo trơn, vừa người. Áo rộng che mất chuyển động của ngực.
- Bật Focus assist của Windows (Win+A → Focus assist → Alarms only) để không có thông báo bật lên giữa lúc quay.
- Đóng các cửa sổ terminal, trình soạn thảo và file `.env` trước khi bấm quay. Trong khung hình chỉ được có cửa sổ app.

**Phần mềm quay màn hình** (chọn một)
- **Xbox Game Bar** (có sẵn): bấm vào cửa sổ app, rồi Win+Alt+R để bắt đầu và dừng. Cách này quay đúng một cửa sổ, có cả tiếng gió của app. File lưu ở `Videos\Captures`.
- **OBS**: dùng Window Capture, chọn cửa sổ Quiet on Set, xuất 1920×1080, 30 fps.

**Máy quay thứ hai** (nên có): đặt điện thoại trên giá, quay nghiêng từ bên cạnh sao cho thấy ngực bạn và một góc màn hình. Khi dựng, mình sẽ ghép cảnh này thành khung nhỏ ở góc. Lý do: preview camera trong app chỉ hiện 7 giây đầu, nên đây là cách duy nhất để giám khảo thấy hơi thở của bạn khớp với gió.
- Không dùng webcam của laptop cho máy quay thứ hai, vì SDK đang giữ camera đó.
- Để khớp hai nguồn hình, mỗi lần bấm `R` thì để điện thoại thấy tay bạn bấm phím.

**Mở app:** chạy `npm start` rồi phóng to cửa sổ app.

## 2. Tập dượt bằng bản mẫu (không tốn credit, khoảng 5 phút)

1. Ở thẻ đồng ý, bấm **No, play the sample**.
2. Bấm **Play the sample** hai lần để có Take 1 và Take 2.
3. Tập các thao tác:
   - Bấm `A` và `B` trong lúc phát (`Space`).
   - Bấm chip **Buoy bell** trên cue sheet, rồi bấm `P` để thu chèn.
   - Bấm nút xoá trên một lane, rồi bấm **Undo**.
   - Bấm **Keep**, rồi bấm **Back to takes**.
4. Tắt app và mở lại bằng `npm start`. Bước này xoá các bản mẫu và để thẻ đồng ý hiện lại từ đầu.

## 3. Quay

Quay thành 5 file riêng. Giữa các file có thể dừng quay, nhưng **không tắt app**.

### File 1: Mở đầu và đồng ý (khoảng 20 giây)

1. Bắt đầu quay. Để màn hình đứng yên 4 giây trên thẻ đồng ý: chưa có bản thu nào, thuyền nằm yên.
2. Đưa chuột chậm qua các dòng của thẻ, mỗi dòng khoảng 1 giây, để người xem đọc kịp.
3. Bấm **Allow camera for takes**. Dừng 2 giây.

### File 2: Take 1, bản "bẩn" (khoảng 45 giây, 1 credit)

Bản này cố ý có nói chuyện và che camera để giám khảo thấy đèn bật.

1. Bấm `R`.
2. **Kiểm tra preview không bị lật hai lần:** khi preview hiện, giơ tay phải lên. Tay phải phải nằm ở **bên phải** khung preview, giống như soi gương. Nếu nó nằm bên trái, ghi lại cho mình và cứ quay tiếp.
3. **Hiệu chỉnh 4 giây:** thở đều và tự nhiên.
4. **Đếm ngược 3 giây**, rồi cảnh bắt đầu. Làm theo đồng hồ timecode ở góc cảnh:

| Timecode | Bạn làm gì | Màn hình phải thấy |
|---|---|---|
| 0–6 s | Thở ra chậm và dài 2–3 lần | Thanh gió lên, buồm căng ở 6 s |
| 7–9 s | Nói một câu, ví dụ "Quiet on set, please" | Đèn **QUIET ON SET** bật, dòng "Movement or talking", gió về 0 |
| 9–12 s | Ngồi yên, thở ra lại | Gió có lại sau khoảng 1,5 giây; chuông phao ở 12 s |
| 13–15 s | Lấy lòng bàn tay che kín camera | Đèn bật vì mất khung hình hoặc mất tín hiệu |
| 15–20 s | Bỏ tay ra, ngồi yên, thở ra chậm | Gió trở lại; mặt nước lặng ở 17–20 s |

5. Hết 20 giây: đèn chuyển sang **CAMERA OFF**, và Take 1 hiện thành một lane gió có các đoạn gạch chéo ở chỗ đèn bật. Giữ yên 3 giây rồi dừng quay.

### File 3: Take 2, bản sạch (khoảng 35 giây, 1 credit)

1. Bấm `R`. Ngồi yên, không nói, không đưa tay lên.
2. Trong cả 20 giây, chỉ thở ra chậm theo nhịp. Ở quanh giây 4–6 thở ra mạnh hơn một chút để buồm căng thật rõ.
3. Hết giờ: CAMERA OFF. Lane của Take 2 hầu như không có gạch chéo. Giữ 3 giây.

### File 4: So A/B và thu chèn (khoảng 50 giây, 1 credit)

1. Lúc này Take 1 ở ô A, Take 2 ở ô B. Bấm vào thước thời gian ở khoảng giây 4, rồi bấm `Space` để phát.
2. Trong lúc phát qua giây 6, bấm `A`, rồi `B`, rồi `A`, mỗi lần cách nhau khoảng 1,5 giây. Người xem sẽ nghe và thấy gió đổi giữa hai bản. Bấm `Space` để dừng.
3. Bấm `B` để Take 2 phát. Bấm chip **Buoy bell** trên cue sheet. Khung chèn 10–14 s hiện lên.
4. Bấm `P`. Camera bật lại; hiệu chỉnh và đếm ngược như cũ; cảnh nhảy tới đoạn 10–14 s. Thở ra đều trong đoạn đó.
5. Xong: Take 3 xuất hiện, dòng phụ ghi đoạn đã thu lại. Giữ 3 giây.

### File 5: Xoá, giữ bản cuối, CAMERA OFF (khoảng 25 giây, không tốn credit)

1. Bấm nút xoá trên lane Take 1. Thanh **Undo** hiện trong 5 giây; để nó tự tắt.
2. Take 3 vẫn đang ở ô B và đang được chọn. Bấm **Keep**. (Không chọn bằng phím số: sau khi xoá Take 1, các phím số đánh lại thứ tự, và phím `3` không còn trỏ vào Take 3.) Màn hình bản cuối phát từ đầu tới cuối. Để nó chạy đủ 20 giây.
3. Bấm **Back to takes**. Đưa chuột qua bảng **Take log** ở cột trái, nơi cột Insights ghi 0. Khi quay, đèn phải ghi **CAMERA OFF**.
4. Dừng quay.

## 4. Dựng (khoảng 80 giây)

Mình dựng nếu bạn gửi các file. Hiệu chỉnh và đếm ngược sẽ được tua nhanh 2×, các đoạn đứng chờ được cắt bớt. Phụ đề dùng đúng các câu dưới đây.

| Thời điểm | Hình | Phụ đề |
|---|---|---|
| 0:00–0:04 | File 1, thuyền yên | Quiet on Set. A foley room where your breath is the wind. |
| 0:04–0:08 | File 1, thẻ đồng ý | Before the camera opens, the app asks. |
| 0:08–0:13 | File 1, bấm Allow | Video stays on this computer. Nothing is recorded. |
| 0:13–0:17 | File 2, preview và khung hình | SmartSpectra finds my face and chest. |
| 0:17–0:20 | File 2, hiệu chỉnh (2×) | Four seconds to learn which way my chest moves when I breathe out. |
| 0:20–0:28 | File 2, 0–6 s | Every exhale is wind. The sail fills at 6 s. |
| 0:28–0:36 | File 2, 7–12 s | Talking moves the chest far more than breath. The light comes on, and no wind is written. |
| 0:36–0:44 | File 2, 13–20 s | Cover the lens and the signal is gone. Wind waits 1.5 s after it returns. |
| 0:44–0:48 | File 2, CAMERA OFF | Camera off. The take is 600 wind values, nothing else. |
| 0:48–0:52 | File 3, tua nhanh | A clean take. |
| 0:52–1:00 | File 4, A/B | A/B, right where the sail fills. |
| 1:00–1:08 | File 4, thu chèn | Punch in over the buoy bell: only 10–14 s is re-recorded. |
| 1:08–1:12 | File 5, xoá | Delete a take. Undo for five seconds. |
| 1:12–1:18 | File 5, bản cuối | Keep one. LLM insights in the take log: 0. |
| 1:18–1:22 | File 5, CAMERA OFF | Built with the Presage SmartSpectra SDK. Not a medical device. |

Khung nhỏ từ điện thoại hiện trong khoảng 0:20–0:44, góc dưới bên phải.

## 5. Trước khi gửi file

- [ ] Không có file `.env`, API key, terminal hay email nào lọt vào khung hình.
- [ ] Không có thông báo Windows nào bật lên.
- [ ] Khi bạn nói, đèn QUIET ON SET có bật.
- [ ] Khi che camera, đèn có bật.
- [ ] Sau mỗi lượt thu, đèn ghi CAMERA OFF.
- [ ] Đã ghi lại tay phải nằm bên nào trên preview.
- [ ] Cột Insights ghi 0. Nếu khác 0, báo mình trước khi dựng, vì phần Consent của bài phải ghi đúng con số đó.

## 6. Nếu có sự cố

| Gặp gì | Làm gì |
|---|---|
| SDK đứng ở "chest not visible" quá 10 giây | Bấm `Esc`, nghiêng màn hình về phía bạn, lùi ra xa hơn một chút, rồi bấm `R` lại |
| Đèn bật liên tục khi đang thở | Ngồi yên hơn, thả lỏng vai, thở bằng ngực chứ không nhún vai |
| Gió yếu | Thở ra chậm và dài hơn, không cần mạnh |
| Hiệu chỉnh ghi "Default" | Vẫn dùng được, nhưng nên quay lại lượt đó |
| Báo lỗi hết credit hoặc lỗi mạng | Dừng lại, báo mình |
| Lỡ đủ 4 bản thu | Xoá một bản rồi thu tiếp (giới hạn 4 bản) |
