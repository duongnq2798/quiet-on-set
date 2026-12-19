# Kết quả phép thử tín hiệu · 19/12/2026

Mã đo trong thư mục này chỉ dùng để thử và sẽ bỏ đi. Riêng các số liệu dưới đây được giữ lại để dùng cho thiết kế và cho bài DEV.

**Điều kiện đo.** Laptop i5-10300H, Windows 10, Integrated Camera 1280×720 @30 fps, phòng có đèn. Dùng `@smartspectra/node-sdk` 3.5.0 chạy ở tiến trình chính của Electron 43.8.1, `enableTelemetry: false`, chỉ yêu cầu `breathingMetrics`. Có một người thử, một lượt hợp lệ dài 241 giây (`runs/2026-12-19T01-49-21-474Z`). Lượt đầu bỏ đi vì camera không thấy ngực: SDK chỉ báo OK trong 1% thời gian.

## Số liệu

| Chỉ số | Kết quả |
|---|---|
| Mẫu ngực (`upperTrace`) | 27–30 mẫu/giây, gần như mỗi khung hình một mẫu. Mỗi gói metrics chứa 1 mẫu mới, không có mẫu nào bị sửa lại sau khi gửi. |
| Trễ giữa timestamp của mẫu và lúc app nhận | Trung vị 10 ms, p90 18 ms. |
| Mẫu đầu tiên | 0,1 giây sau khi SDK vào trạng thái chạy. Cờ `stable` chỉ bật sau khoảng 33 giây. Sóng đã đúng chiều từ trước khi có cờ này (xem `trace.png`). |
| Mẫu bụng (`lowerTrace`) | **Không có mẫu nào** khi đặt camera laptop ở khung đầu và ngực. |
| Chiều sóng | Hít vào thì sóng ngực **đi lên**. |
| Sóng có theo đúng nhịp thở không | 28/33 nửa nhịp đúng chiều (85%, đoán ngẫu nhiên là 50%). 15/17 lần hít vào có phản hồi trong vòng 1 giây, trung vị 0,4 giây. Tương quan cực đại là 0,27 ở độ trễ −0,4 giây, tức ngón tay bấm phím chậm hơn lồng ngực. |
| Xoay vai khi đang nín thở | **5/5 lần báo nhầm.** Dao động lớn gấp 1,05–2,6 lần một hơi thở. SDK báo mã 12 (cử động quá nhiều) 158 lần, nhưng không phải lần xoay nào cũng có mã này. |
| Đọc to | Sóng dao động gấp **6,5 lần** lúc thở yên. Tỷ lệ thời gian SDK báo OK giảm còn 67%. |
| Che camera | Cả 3 lần SDK đều báo không OK, khi đó không còn mẫu nào gửi về. Bỏ tay ra thì 0,4–0,5 giây sau SDK báo OK lại. **Sau lần mở thứ 3 có một gai nhiễu lớn tới ±700**. Cần bỏ qua vài giây mẫu đầu sau khi tín hiệu quay lại. |
| Insight LLM | **SDK tự gửi 4 lần**, ở giây 50, 109, 170 và 230, dù đã tắt telemetry. Lần đầu khớp với lúc nhịp thở có confidence lần đầu (khoảng 41 giây sau khi SDK chạy), sau đó cứ 60 giây một lần. Nội dung gồm nhịp thở kèm lời nhận xét kiểu "falls within a calm, healthy range". Thư viện JS không có tuỳ chọn nào để tắt. |
| Kết nối mạng | `cont-api.physiology.presagetech.com:443` mở suốt phiên. Lượt đầu còn có 3 máy chủ CloudFront kết nối qua cổng 80 trong 60 giây đầu, chưa rõ để làm gì. |

## Phép thử insight · 3 phiên SDK ngắn (`runs/2026-12-19T02-00-02-524Z`)

| Phiên | SDK chạy | Mẫu ngực | Nhịp thở có confidence | Insight |
|---|---:|---:|---|---:|
| 1 | 36,8 giây | 1.054 | không có | 0 |
| 2 | 37,4 giây | 1.053 | không có | 0 |
| 3 | 37,5 giây | 1.047 | không có | 0 |

- Ba phiên chạy tổng cộng 111,7 giây mà **không có insight nào**. Ở lượt dài, insight đầu tiên đến sau 41 giây và lần thứ hai sau 100 giây. Vậy bộ đếm insight **không cộng dồn qua các phiên**. Insight có vẻ đi kèm lúc nhịp thở có confidence lần đầu, khoảng 41 giây sau khi SDK chạy.
- Thời gian từ `start()` tới khi SDK chạy là 11 giây ở phiên đầu và khoảng 6 giây ở các phiên sau.
- Tỷ lệ thời gian SDK báo OK lần lượt là 89%, 99% và 99%. Sóng ngực đến đều khoảng 28 mẫu/giây.
- Giới hạn: mới thử với một người trên một máy, bản SDK 3.5.0. Ứng dụng thật nên tự **tắt SDK trước 35 giây chạy**, vẫn đếm sự kiện `insight`, và nói rõ trong mục Consent phần nào là đã đo, phần nào là giả định.

## Đối chiếu với ngưỡng trong 03-insights

| Ngưỡng | Kết quả |
|---|---|
| ≥ 8/10 lần khớp | **Đạt**: 15/17 lần, và 85% nửa nhịp đúng chiều. |
| ≤ 1/5 lần báo nhầm khi xoay vai | **Không đạt**: 5/5. |
| 3/3 lần che camera đều làm dừng | **Đạt**, nhưng phải chặn gai nhiễu ngay sau khi tín hiệu quay lại. |

## Ảnh hưởng tới thiết kế

1. Thở yên thì sóng đủ nhanh và đúng chiều để điều khiển trực tiếp. Có thể bỏ bước làm nóng 30 giây vì sóng dùng được trước khi có cờ `stable`.
2. Cử động và lời nói tạo nhiễu lớn hơn chính hơi thở. Ứng dụng phải có trạng thái "giữ yên": khi SDK báo không OK, hoặc khi sóng đổi nhanh bất thường so với mức đã hiệu chỉnh, thì ngừng tạo gió và báo lý do. Không được coi nhiễu là gió.
3. Lời nói làm hỏng tín hiệu. Cảnh thu tiếng động vì vậy phải là một phòng thu im lặng, đúng như phòng tiếng động thật, nơi người chơi thở mà không phát ra tiếng.
4. Chỉ dùng sóng ngực. Không hứa đo bằng bụng trên camera laptop.
5. Insight LLM gửi nhịp thở ra khỏi máy. Mỗi lượt thu bật một phiên SDK riêng và tắt trước 35 giây chạy thì không có insight (đã đo 3/3 phiên). Ứng dụng vẫn ghi lại và báo nếu có insight đến, đồng thời không hiển thị nội dung insight.

## Phép thử chỉ yêu cầu sóng ngực (19/12, `scripts/probe-chest-only.cjs`)

| Lần | Yêu cầu | Kết quả |
|---|---|---|
| 1–2 | `CHEST_BREATHING` | Không chạy sau 40 giây. Mã kiểm tra đứng ở 7 (không thấy ngực) và 16 (mặt quá thấp). |
| Đối chứng | `breathingMetrics` | Cũng không chạy, đứng ở mã 7. Vậy lỗi do khung hình, không do bộ chỉ số. |
| Ảnh khung hình | | Camera chĩa lên trần, ngực bị cắt ở mép dưới. Sau khi gập màn hình về phía người ngồi thì SDK chạy. |
| 3 | `CHEST_BREATHING` | Chạy 61 giây, 1822 mẫu ngực (khoảng 30 Hz), **0 insight** dù đã qua mốc 41 giây. |

- Ứng dụng chỉ yêu cầu `CHEST_BREATHING`. Đây là lớp chặn insight thứ hai, cùng với bộ hẹn giờ tắt ở giây 34.
- SDK **không chạy cho tới khi mã kiểm tra về 0**. Màn hình mở camera phải chỉ rõ cách chỉnh khung hình theo mã (nhất là mã 7), có ảnh xem trước.
- Giới hạn: một lần 61 giây, một người, một máy.

