# Studio Lapisan Sempadan Plat Rata (Flat Plate Boundary Layer Studio v2.2)

Aplikasi simulasi kejuruteraan 2D interaktif (**Vite + Vanilla JS + Tailwind CSS + Canvas 2D + Chart.js**, tema *Bright Studio*) yang menyatukan **Mekanik Bendalir** ($Re_x, \delta, \tau_w, C_{f,x}, F_D$) dengan **Pemindahan Haba** ($\delta_t, Pr, Nu_x, h_x, \dot{Q}$, dan **Analogi Reynolds–Chilton–Colburn**) bagi aliran luaran merentasi plat rata — sedia untuk hos di **Vercel** dan sematan (*Embed URL*) di **Google Sites**.

## Penambahbaikan Utama v2.2 (Bebas Kekeliruan Visual & Sifat Dinamik T_f)
1. **Pemisahan Tegas Palet Warna (Tiada Pertindihan Merah):**
   - **Laminar:** Biru Langit (`#0284c7`) • **Peralihan:** Amber (`#d97706`) • **Bergelora & Geseran ($C_{f,x}, \tau_w$):** Ungu (`#7c3aed`).
   - **Oren–Merah** kini dikhaskan 100% untuk **Haba / Lapisan Terma ($\delta_t$)**.
2. **Sifat Termofizikal Dinamik pada Suhu Filem $T_f = (T_s + T_\infty)/2$:**
   - Jadual interpolasi buku teks (*Çengel & Incropera*) bagi **Udara, Air, Minyak Enjin**, dan **Natrium Cecair**, lengkap dengan lencana $T_f$ dan amaran ketelusan pengapitan (*clamping*) apabila melangkaui had jadual.
3. **Kawalan & Kejelasan Visual Bebas Keliru:**
   - **Unit Auto-Skala:** $F_D/W$ (`µN/m`, `mN/m`, `N/m`), $\tau_w$ (`mPa`, `Pa`), dan $\dot{Q}/W$ (`W/m`, `kW/m`) agar nilai rendah tidak dibundarkan menjadi `0.00`.
   - **Graf 1 Bebas Tindih:** Bacaan tepat $C_{f,x}$ & $h_x$ pada Prob dipindahkan ke bar tajuk atas Graf 1.
   - **Togol Sublapisan Likat:** Label telus `Sublapisan Likat (dibesarkan)` boleh ditogol on/off di bawah kanvas.
   - **Penanda Zum Keluar Graf 2:** Lencana `Skala y/δ dizum keluar utk δₜ` muncul automatik bagi logam cecair ($\delta_t \gg \delta$).

## Cara Deploy ke Vercel & Semat di Google Sites
1. Muat naik (*push*) semua fail dalam folder ini ke repositori GitHub anda.
2. Import di [Vercel](https://vercel.com) (Vite dikesan secara automatik) dan klik **Deploy**.
3. Di Google Sites: **Insert -> Embed -> By URL**, tampal URL Vercel, pilih **Whole page**.
