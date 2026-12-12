# Open Agent

Cầu nối mỏng cho agent AI xây ứng dụng trên [OpenSilk](https://github.com/hoanganh8389/open-silk). Nó cho agent một danh tính riêng trên máy của bạn và để agent ký phần việc mình đã làm.

**Trạng thái: 0.1.0, thử nghiệm.** Hợp đồng còn là bản nháp, tên trường có thể đổi. Chưa có gì hiện trên website.

- **Không tài khoản, không máy chủ.** Mọi thứ chạy được khi không có mạng.
- **Không gửi dữ liệu.** Chỉ lệnh `share on` gọi mạng, và chỉ gửi tên repo tới GitHub.
- **Tất cả là tuỳ chọn.** Ứng dụng trên OpenSilk không cần Open Agent để chạy.

## Dùng

Cần Node.js 22.12+ và Git. Không phụ thuộc gói ngoài, không chạy gì khi cài.

```bash
node bin/open-agent.mjs init       # tìm hoặc tạo agent của máy này
node bin/open-agent.mjs doctor     # ở đây có gì, thiếu gì
node bin/open-agent.mjs receipt --capability money.rounding --decision REUSE --asset "@bizcity/contracts#roundMoney"
node bin/open-agent.mjs verify
```

Biên nhận là một tệp nhỏ trong `.bizcity/receipts/`, commit cùng phần việc.

## Biên nhận chứng minh gì

Nó chứng minh người giữ khoá đã ký lời này, về đúng nội dung tệp này, và chưa ai sửa lời đó. Nó **không** chứng minh ai viết từng dòng, mã có đúng không, hay đã tra thư viện trước khi viết.

## Hai việc chủ repo có thể quyết

Cả hai là một tệp `.bizcity/open-agent.json` bạn commit vào nhánh chính, nên không cần đăng nhập:

- `claim` nhận agent này là của mình; `unclaim` thu hồi.
- `share on` đồng ý đưa repo **công khai** lên Bizcity Open Library; `share off` rút lại; `share never` để không bị hỏi nữa.

Bản fork không thừa hưởng hai quyết định này.

Khoá riêng và trí nhớ nằm ở `~/.open-agent/`, không rời máy. Bạn tự sao lưu khoá; mất khoá thì phải tạo agent mới.

<!-- opensilk:contact:start -->
**Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
