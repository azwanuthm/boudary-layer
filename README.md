# Studio Lapisan Sempadan Plat Rata (Flat Plate Boundary Layer Studio v2.0)

Aplikasi simulasi kejuruteraan 2D interaktif (**Vite + Vanilla JS + Tailwind CSS + Canvas 2D + Chart.js**, tema *Bright Studio*) yang menyatukan **Mekanik Bendalir** ($Re_x, \delta, \tau_w, C_{f,x}, F_D$) dengan **Pemindahan Haba** ($\delta_t, Pr, Nu_x, h_x, \dot{Q}$, dan **Analogi Reynolds–Chilton–Colburn**) bagi aliran luaran merentasi plat rata — sedia untuk hos di **Vercel** dan sematan (*Embed URL*) di **Google Sites**.

## Ciri Utama v2.0
1. **Enjin Fizik Berketepatan Tinggi (`src/physics.js`):**
   - 3 Rejim aliran licin: **Laminar ($Re_x < 5\times 10^5$)**, **Peralihan ($5\times 10^5 \le Re_x \le 10^6$)**, dan **Bergelora ($Re_x > 10^6$)** + mod **Pinggir Hadapan Tripped (Bergelora dari $x = 0$)**.
   - 4 Bendalir Piawai Buku Teks (*Çengel & Incropera*): **Udara 20°C**, **Air 20°C**, **Minyak Enjin 60°C**, dan **Logam Cecair (Natrium 200°C)** — lengkap dengan korelasi khas logam cecair ($Nu_x = 0.565\,Pe_x^{1/2}$) & *Churchill–Ozoe* bagi $Pr < 0.6$.
   - Mengira kedua-dua kecerunan dinding tak berdimensi $(\partial u^*/\partial \eta)_0$ DAN kecerunan fizikal sebenar $(\partial u/\partial y)_{y=0}$ [$\text{s}^{-1}$] serta tegasan ricih $\tau_w(x)$ [Pa].
   - Semakan masa nyata **Analogi Chilton–Colburn** ($C_{f,x}/2$ lwn. $St_x Pr^{2/3}$) serta integrasi berangka Daya Seretan ($F_D/W$) & Kadar Haba ($\dot{Q}/W$).
2. **Visualisasi Canvas 2D 60 FPS (`src/simulation.js`):**
   - Enjin zarah & ekor halaju 60 FPS bebas *lag* (menggantikan mutasi SVG DOM) dengan pesongan anjakan ($v > 0$), gelombang *Tollmien–Schlichting*, dan Sublapisan Likat.
   - Lencana **Skala Menegak Dibesarkan (cth: Skala Y ×22)** bagi memelihara kesedaran andaian lapisan nipis Prandtl ($\delta \ll x$).
   - **Demonstrasi Kuliah 4 Babak** (termasuk *Dye Line* ungu Babak 2) & **Makmal Prandtl Interaktif** ($Pr = 0.01 \rightarrow 1000$).
3. **2 Graf Adaptif (`src/charts.js`) & P&P Lengkap:**
   - **Graf 1:** $C_{f,x}(x)$ & $h_x(x)$ sepanjang plat (menunjukkan lonjakan serentak di peralihan) + togol **Kunci Paksi**.
   - **Graf 2:** Profil bertindih **Halaju $u/U_\infty$** vs. **Suhu $\theta(y)$** bersama *ghost curve* dan garis tangen dinding $\partial u/\partial y|_{y=0}$.
   - **Mod Uji Pemahaman (Quiz Mode)**, **Pengiraan Langkah demi Langkah**, **Jambatan Konsep Plat Rata ↔ Paip**, dan **Laporan Luar Talian 1-Klik `.html` (PDF A4)**.

## Cara Jalankan Secara Tempatan
```bash
npm install
npm run dev
```

## Cara Deploy ke Vercel & Semat di Google Sites
1. Muat naik (*push*) semua fail dalam folder ini ke repositori GitHub anda.
2. Import di [Vercel](https://vercel.com) (Vite dikesan secara automatik) dan klik **Deploy**.
3. Di Google Sites: **Insert -> Embed -> By URL**, tampal URL Vercel, pilih **Whole page**.
