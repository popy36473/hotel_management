# Hình ảnh Luxury Hotel

Bộ ảnh dùng để minh họa giao diện đồ án. Ảnh không xác nhận nội thất thực tế của một phòng cụ thể.

## Ảnh chụp

Tệp [photos.json](src/assets/photos.json) lưu mã ảnh của Unsplash. Xem [giấy phép Unsplash](https://unsplash.com/license) trước khi sử dụng ảnh cho một mục đích khác.

Chạy `npm.cmd run images` trong `frontend` khi có Internet để tải ảnh WebP về `public/images/`. Lệnh bỏ qua các tệp đã có. Có thể thay ảnh bằng ảnh khách sạn có quyền sử dụng, giữ tên tệp như `resort.webp` hoặc `deluxe.webp`. Khởi động lại Vite hoặc build lại để cập nhật danh sách tệp ảnh cục bộ.

[Photo](src/components/common/Photo.tsx) ưu tiên ảnh cục bộ. Khi chưa tải ảnh, trình duyệt sử dụng CDN Unsplash với kích thước theo màn hình. Nếu trình duyệt ngoại tuyến hoặc tải ảnh thất bại, giao diện dùng bộ minh họa có sẵn trong [public/images/backup](public/images/backup). Việc chọn ảnh không tác động đến dữ liệu phòng từ API.

| Mã ảnh | Ảnh chụp chính | Minh họa dự phòng |
| --- | --- | --- |
| `resort` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=1280&q=80) | [resort.webp](public/images/backup/resort.webp) |
| `pool` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1540541338287-41700207dee6?w=1280&q=80) | [pool.webp](public/images/backup/pool.webp) |
| `exterior` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1280&q=80) | [exterior.webp](public/images/backup/exterior.webp) |
| `lobby` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1564501049412-61c2a3083791?w=1280&q=80) | [lobby.webp](public/images/backup/lobby.webp) |
| `restaurant` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1280&q=80) | [restaurant.webp](public/images/backup/restaurant.webp) |
| `spa` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1600334089648-b0d9d3028eb2?w=1280&q=80) | [spa.webp](public/images/backup/spa.webp) |
| `standard` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=1280&q=80) | [standard.webp](public/images/backup/standard.webp) |
| `superior` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1631049307264-da0ec9d70304?w=1280&q=80) | [superior.webp](public/images/backup/superior.webp) |
| `deluxe` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=1280&q=80) | [room.webp](public/images/backup/room.webp) |
| `family` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=1280&q=80) | [family.webp](public/images/backup/family.webp) |
| `suite` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=1280&q=80) | [suite.webp](public/images/backup/suite.webp) |
| `room` | [Ảnh trên Unsplash](https://images.unsplash.com/photo-1560448204-603b3fc33ddc?w=1280&q=80) | [room.webp](public/images/backup/room.webp) |

[Quy tắc chọn ảnh](src/utils/photos.ts) ánh xạ năm hạng phòng theo tên, dùng `room` cho hạng mới. Ảnh minh họa dự phòng của `deluxe` và `room` dùng chung một tệp.

## Minh họa dự phòng

11 ảnh dự phòng được tạo bằng công cụ ImageGen tích hợp, sau đó nén thành WebP. Các ảnh này là minh họa AI. Dưới đây là nội dung đã dùng để tạo từng ảnh.

### resort.webp

```text
Use case: photorealistic-natural. Create a standalone wide landscape editorial resort photograph, 2:1 or 16:9, as the offline cover illustration for a Vietnamese beachfront hotel. Blue hour on the Da Nang coast, soft peach and muted lavender evening sky over a distant headland. The entire lower foreground is a tranquil deep teal infinity pool with small realistic ripples reflecting warm amber lights. Left third has a sophisticated low-rise resort building with layered terraces, limestone, dark teak slats, palm trees, tall glowing windows. Right edge framed by two tall slightly leaning coconut palms, cream parasols and a few meticulously arranged timber loungers on the pool deck. Keep the middle open and uncluttered with a clean uninterrupted ocean horizon and dusk sky for a separate page title overlay. Elegant understated architecture, cinematic natural colour balance, true optical detail, professional hospitality photography, camera at eye level with a 24mm tilt-shift lens, full bleed, straight verticals. No people, no visible sign, no typography, no logo, no UI, no watermark, no border, no garish colours, no lens flares.
```

### room.webp

```text
Use case: photorealistic-natural. Create a full-bleed horizontal 3:2 editorial photograph as offline imagery for a minimalist five-star hotel on the Da Nang coast. A restful, uncluttered hotel bedroom in warm natural neutrals. Crisp white king-size bed, linen coverlet in oatmeal, dark teak bedside tables and headboard, warm brass pendant, folded cotton, large floor to ceiling window on the right with sheer white drapery and a distant blue sea horizon. Beautiful tactile surfaces, soft sidelight from the right in the late afternoon, gentle shadows, premium and contemporary yet inviting. Three-quarter view from one corner, 28 mm perspective, architectural lines straight, inviting natural light, realistic photography rather than a CG render. No people, no visible typography, no UI, no sign, no logo or watermark.
```

### lobby.webp

```text
Use case: photorealistic-natural. Horizontal 3:2 editorial architectural image for an offline hotel lobby illustration, full bleed. Double-height open-air lobby at an intimate contemporary Vietnamese coastal resort in Da Nang. Warm ivory limestone columns and a slatted dark teak ceiling, refined low cream linen seating in the foreground, a single broad ceramic vase of large tropical foliage on a round stone table. A welcoming stone reception desk and two sculptural suspended handwoven lanterns to the left, open archways giving a framed view through lush palms to the blue sea on the right. Daylight streams in from the right onto a polished travertine floor. Photographic realism with tactile natural textures and a restrained colour palette, beautifully composed professional travel magazine photographer, eye level, 28mm corrected perspective, balanced midtones. No people, signage, words, lettering, logos, screens, watermark, or borders.
```

### standard.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. A compact and refined standard guest bedroom, viewed squarely from the foot of the bed with a symmetrical composition. One queen bed in crisp white percale, a thin muted olive throw, light oak headboard, two black and brass reading lights and one large framed abstract landscape on the warm plaster wall. A suggestion of daylight filtering through a sheer curtain along the far left edge. Show the entire bed. Simplicity and soft morning light.
```

### superior.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. An airy superior hotel bedroom photographed diagonally looking from the foot of a large bed on the right toward floor to ceiling windows on the left, green palm trees softly out of focus beyond the glass. Sand-coloured upholstered headboard, dark walnut framing and a narrow cream lounge chair in the corner beside a small round coffee table. A woven pendant, a small writing desk in the background, warm natural daylight filtering through linen curtains. Fresh white sheets with a folded rust-coloured bed scarf. Serene garden-facing room.
```

### family.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. Wide light-filled family hotel room. Two neat matching queen beds side by side, white linen with subtle sage green cushions, single shared wooden nightstand, long woven rattan headboard with a delicate botanical print above, floor to ceiling glass doors opening onto the greenery of palms. Cream curtains and pale oak, soft golden light. Three quarter view, both beds fully in frame, realistic and welcoming.
```

### suite.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. Spacious corner suite with an unobstructed view of the blue sea and distant headland through floor-to-ceiling windows across the background. A linen sofa and wooden coffee table in the foreground left, a beautiful white king bed on the right, low textured bench, high dark timber beam ceiling, light limestone flooring, warm soft golden-hour light, lofty residential feel with generous space between bed and lounge.
```

### pool.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. A quiet outdoor infinity swimming pool looking straight out over the ocean toward a distant hazy headland on a sunny, clear late morning. Azure and deep teal water with caustics, two cream parasols and natural timber loungers to the left, leaning palms on right at a luxury coastal resort, sunlit sandstone paving. Wide view, clear uncluttered centre, refined and refreshing.
```

### exterior.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. A wide exterior of an elegant four-storey beachfront resort building at late blue hour, viewed from a lush palm garden across a shallow reflecting pool. Warm glowing guest rooms, illuminated dark teak screens and pale stone arches on the ground floor. A few balmy palm trees framing the edges and a tranquil sky, dramatic and composed but restrained.
```

### spa.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. Quiet spa room, a low massage table with pristine rolled white towels and one small ceramic bowl of frangipani in the foreground, a tall length of sheer linen drapery to the left, secluded tropical greenery through a window with dark wood slats, diffused morning sunlight casting a delicate pattern of light on warm stone. No person.
```

### restaurant.webp

```text
Use case: photorealistic-natural. Offline hospitality website illustration. One single full-bleed horizontal 3:2 architectural travel editorial photograph of a quiet minimalist luxury beachfront hotel in Da Nang, Vietnam. Natural material palette, honey teak, ivory limestone, linen. Photoreal tactile detail, soft natural light and balanced tones, subtle imperfections, eye-level 28mm professional lens, straight lines and well-styled clean spaces. No people, no branding, no text, no UI, no logo, no watermark, no borders. High-end beachfront restaurant in a timber pavilion with open arches and a view to a soft ocean horizon. Wood dining tables laid with contemporary white china, wine glasses and white linen, dark cane seating, warm sculptural bamboo pendants, lush greenery outside, quiet early evening, sophisticated and welcoming.
```
