# Observatorium Kaldera Toba · WebGIS Deforestasi & Audit Kualitas Data (SDG 15)

Platform WebGIS dan proyek desktop QGIS terpadu untuk **Pemantauan Deforestasi Multi-Temporal Kawasan Danau Toba (2000–2020)** lengkap dengan analisis geodesi lintas zona UTM 47N / 48N, statistik equal-area `EPSG:6933`, alat ukur SIG interaktif, serta audit kualitas data spasial Tahap 1 dan Tahap 2 (Sub-CPMK 7 & 8).

## Fitur Utama

1. **Peta Dasar Online Real-Time**: Menggunakan ubin daring **OpenStreetMap Standar**, **OpenTopoMap**, **CARTO Positron**, dan **Esri World Imagery** (tanpa ketergantungan berkas `.tif` maupun overlay gambar lokal).
2. **Time-Series Global Forest Watch v1.12 (2000–2020)**: Slider tahun interaktif untuk mode kumulatif (`72.241,92 ha` kehilangan terhadap baseline `380.574,36 ha` pada tahun 2000) dan tahun tunggal beserta grafik batang klik-langsung.
3. **Data Nyata Terverifikasi**:
   - `52` titik stasiun pantau & Ground Control Point (GCP) nyata dari Overpass OSM dan elevasi **Copernicus DEM GLO-90**.
   - Poligon hutan, perkebunan, dan badan air Danau Toba dari OpenStreetMap + `4` koridor akses jalan lingkar kaldera nyata dari **OSRM**.
   - Kerangka meridian sentral UTM 47N (`99° BT`), batas UTM 47N/48N (`102° BT`), kotak analisis `EPSG:6933`, dan vektor residu GCP.
4. **Alat Analisis SIG Interaktif**: Deteksi lokasi (`map.locate()`), ukur jarak Haversine, ukur luas Spherical Shoelace, pembuatan zona buffer, penambahan titik survei lapangan + ekspor GeoJSON, serta pencarian dan filter 7 kabupaten DTA.
5. **Evaluasi Kualitas Data Tahap 2 Lengkap**:
   - **Akurasi Posisi (`52` GCP)**: `RMSE_2D = 0,580 m`, `CE90 = 0,880 m` (memenuhi batas SNI 1:5.000 `<= 2,50 m`), `LE90 = 0,614 m`, bebas bias sistematis (`|mean|/RMSE = 0,119`), dan Elips Kesalahan 95% (`a = 1,07 m, b = 0,94 m`).
   - **Matriks Konfusi (`120` Poligon, 4 Kelas)**: `Overall Accuracy = 91,67%`, `Cohen's Kappa = 0,8881` (*Almost Perfect*), lengkap dengan grafik PA/UA dan Audit Berbobot 7 Dimensi.
6. **Modul Perkuliahan Lengkap**: Kalkulator proyeksi UTM 47N/48N & `EPSG:6933`, `18` kajian esai terkurasi (Tahap 1 & Tahap 2), Kanban 9 kartu berstatus persisten, Checklist mutu 10 butir, dan Kuis evaluasi 13 soal.

## Struktur Berkas

```text
Atlas-Toba-Data-Asli/
├── index.html                  # Halaman utama WebGIS (root GitHub Pages)
├── .nojekyll                   # Konfigurasi statis GitHub Pages
├── assets/                     # CSS observatorium & modul JavaScript interaktif
├── vendor/                     # Pustaka Leaflet CSS & JS lokal + ikon
├── data/                       # GeoJSON nyata, CSV Hansen 2000-2020, QML & bundle JS
├── evaluasi/                   # Data uji 52 GCP, 120 poligon, skrip hitung_akurasi.py & JSON
├── proses/bangun_qgis.py       # Skrip generator proyek QGIS tanpa .tif
└── qgis/
    ├── Atlas-Toba-SDG15.qgz    # Proyek QGIS 3.34+ (OSM Online + GFW + GeoPackage)
    └── Atlas-Toba-SDG15.gpkg   # Basis data spasial GeoPackage EPSG:4326/32647
```

## Cara Unggah ke GitHub & Mengaktifkan GitHub Pages

1. Ekstrak seluruh isi arsip ZIP ke folder kerja Anda.
2. Buat repositori publik baru di GitHub (misalnya `atlas-toba-sdg15-webgis`).
3. Unggah seluruh isi folder ini ke branch `main` (pastikan `index.html` dan `.nojekyll` berada langsung di root repositori).
4. Buka menu **Settings -> Pages**, pilih **Source: Deploy from a branch**, lalu pilih branch `main` dan folder `/(root)`.
5. Klik **Save**, tunggu 1–2 menit hingga tautan live demo muncul dan siap diuji pada desktop maupun ponsel (`375 px`).

## Menjalankan Proyek QGIS Secara Lokal

1. Pastikan komputer terhubung internet untuk memuat layer OpenStreetMap dan Global Forest Watch.
2. Buka berkas `qgis/Atlas-Toba-SDG15.qgz` di QGIS 3.34 atau yang lebih baru.
3. Jalankan ulang evaluasi statistik di terminal dengan `python evaluasi/hitung_akurasi.py`.
