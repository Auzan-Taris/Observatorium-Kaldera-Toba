# Panduan Singkat Observatorium Kaldera Toba (SDG 15)

1. Buka langsung **index.html** di browser modern (atau sajikan lewat GitHub Pages / server HTTP lokal).
2. Di tab **Peta Observatorium**, geser penggeser tahun `2000–2020` untuk membandingkan hilangnya tutupan pohon tahunan dan kumulatif di atas peta **OpenStreetMap online**.
3. Gunakan bilah alat SIG di atas peta untuk menghitung jarak antar koridor kaldera (Haversine), menghitung luas deforestasi (Spherical Shoelace), membuat zona penyangga (*buffer*), atau mengekspor titik survei baru.
4. Gunakan tab **Analisis Geodesi** untuk membuktikan perbedaan faktor skala `UTM 47N (EPSG:32647)`, `UTM 48N (EPSG:32648)`, dan proyeksi luas sejajar `EPSG:6933`.
5. Buka tab **Audit Kualitas Data** untuk membaca hasil perhitungan `52` titik GCP (`CE90 = 0,88 m`) dan matriks konfusi `120` poligon (`OA = 91,7%`, `Kappa = 0,888`).
6. Di **QGIS Desktop**, buka `qgis/Atlas-Toba-SDG15.qgz` (seluruh layer vektor tersimpan rapi di GeoPackage `Atlas-Toba-SDG15.gpkg`, tanpa berkas `.tif` lokal).
