# Gratitude Journal — three.js sürümü

Yayın: https://gratitude-journal-site.vercel.app/
Kaynak: https://github.com/ertekin43/gratitude-journal-site

Tüm sayfalar (EN/TR/DE/FR/ES/JA) ve içerik korunmuştur. Üzerine bir three.js katmanı eklendi (`gl.js`, three.js içinde paketlenmiş, internet gerektirmez).

## 3D bölümler
- **Hero:** Resmi sahne derinlik haritalı parallax + su parıltısı + gün doğumu ışıması, gerçek 3D telefon (ekran içeriği sayfadaki metinlerden çizilir, dile göre değişir), süzülen yapraklar ve ışık tozları.
- **Kütüphane:** 8 kitaplık 3D kapak akışı (sürükle, tıkla, ok tuşları, noktalar; otomatik döner).
- **Görünüm / Premium:** DOM'a hizalı 3D tema kartları (üzerine gelince eğilir, ışık süpürür).
- **Geçmiş ve Profil:** Yıllık mozaiği temsil eden 53×7 3D sütun ızgarası (arka plan).
- **Sayfa geneli:** Kaydırmayla parallax yapan hafif yaprak katmanı.

## Çalıştırma
ES/WebGL dokuları güvenlik nedeniyle `file://` ile yüklenemez; bu durumda site otomatik olarak orijinal HTML/CSS tasarımına düşer. 3D için bir sunucudan açın:

    cd website && python3 -m http.server 8000     # sonra http://localhost:8000

ya da herhangi bir statik hosting'e (Netlify, GitHub Pages, Vercel…) yükleyin.

## Düzenleme
Kaynak: `src-three/main.js`. Derlemek için: `cd src-three && npm i && npm run build` (gl.js'i yeniden üretir).

`prefers-reduced-motion` ve WebGL'siz tarayıcılarda sade sürüm çalışır. Ayrıca ikon yolundaki küçük bir SVG hatası (kulaklık ikonu) düzeltildi.
