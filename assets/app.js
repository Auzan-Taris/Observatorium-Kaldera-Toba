"use strict";

(function () {
  const B = window.TOBA_BUNDLE || {};
  const FMT = (v, d = 2) => Number(v).toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: d });
  const $ = (id) => document.getElementById(id);

  // =========================================================================
  // 1. NAVIGATION RAIL & TABS
  // =========================================================================
  const rail = $("nav-rail");
  $("mobile-menu-btn").addEventListener("click", () => rail.classList.add("open"));
  $("rail-close").addEventListener("click", () => rail.classList.remove("open"));

  const navBtns = Array.from(document.querySelectorAll(".nav-btn"));
  const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
  navBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      navBtns.forEach((b) => b.classList.toggle("active", b === btn));
      tabPanels.forEach((p) => p.classList.toggle("active", p.id === `tab-${target}`));
      rail.classList.remove("open");
      if (target === "peta" && map) {
        setTimeout(() => map.invalidateSize(), 120);
      }
    });
  });

  // =========================================================================
  // 2. LEAFLET MAP + REAL ONLINE BASEMAPS + GFW DYNAMIC LOSS
  // =========================================================================
  const TOBA_BOUNDS = [[2.255, 98.425], [2.975, 99.160]];
  const map = L.map("map", {
    center: [2.615, 98.795],
    zoom: 10,
    minZoom: 8,
    maxZoom: 18,
    zoomControl: true,
  });
  L.control.scale({ imperial: false, metric: true }).addTo(map);

  // On file:// browsers send no Referer, so tile.openstreetmap.org returns a 403 block tile.
  // Use the FOSSGIS OSM Standard mirror there; use the official server on http(s).
  const osmUrl = window.location.protocol === "file:"
    ? "https://tile.openstreetmap.de/{z}/{x}/{y}.png"
    : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const osmStandard = L.tileLayer(osmUrl, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  const openTopo = L.tileLayer("https://tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxZoom: 17,
    attribution: '&copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC BY-SA) &bull; SRTM',
  });

  const cartoLight = L.tileLayer("https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png", {
    subdomains: "abc",
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors &bull; Humanitarian OpenStreetMap Team',
  });

  const esriSat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 18,
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
  });

  let gfwLayer = null;
  let residualOn = false;

  const lyrPts = L.layerGroup().addTo(map);
  const lyrPoly = L.layerGroup().addTo(map);
  const lyrRoad = L.layerGroup().addTo(map);
  const lyrGeo = L.layerGroup().addTo(map);
  const lyrSamp = L.layerGroup();
  const lyrMeasure = L.layerGroup().addTo(map);
  const lyrUserPts = L.layerGroup().addTo(map);

  L.control.layers(
    {
      "OpenStreetMap Standar (Online)": osmStandard,
      "OpenTopoMap (Topografi Kaldera)": openTopo,
      "OpenStreetMap Humanitarian (Terang)": cartoLight,
      "Esri World Imagery (Satelit)": esriSat,
    },
    {
      "Stasiun & 52 GCP Toba": lyrPts,
      "Tutupan Lahan & Danau (OSM)": lyrPoly,
      "Koridor Jalan Kaldera (OSRM)": lyrRoad,
      "Meridian UTM 47N/48N & Residu": lyrGeo,
      "120 Poligon Validasi Klasifikasi": lyrSamp,
      "Titik Survei Tambahan Pengguna": lyrUserPts,
    },
    { collapsed: true }
  ).addTo(map);

  // Sync Leaflet control changes with sidebar checkboxes
  const syncCheckboxes = [
    ["lyr-pts", lyrPts],
    ["lyr-poly", lyrPoly],
    ["lyr-road", lyrRoad],
    ["lyr-geo", lyrGeo],
    ["lyr-samp", lyrSamp],
  ];
  syncCheckboxes.forEach(([id, grp]) => {
    $(id).addEventListener("change", (e) => {
      if (e.target.checked) grp.addTo(map);
      else map.removeLayer(grp);
    });
  });

  // Populate Regency Dropdown & Render Points
  const allPts = (B.stasiun && B.stasiun.features) || [];
  const kabSet = Array.from(new Set(allPts.map((f) => f.properties.kabupaten))).sort();
  const kabSel = $("kab-filter");
  kabSet.forEach((k) => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = k;
    kabSel.appendChild(opt);
  });

  function renderPoints() {
    lyrPts.clearLayers();
    const q = $("search-input").value.trim().toLowerCase();
    const kf = kabSel.value;
    const filtered = allPts.filter((f) => {
      const p = f.properties;
      const matchKab = kf === "ALL" || p.kabupaten === kf;
      const matchQ = !q || `${p.id} ${p.nama} ${p.kabupaten} ${p.kategori}`.toLowerCase().includes(q);
      return matchKab && matchQ;
    });
    filtered.forEach((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const isDta = p.kategori.includes("DTA");
      const m = L.circleMarker([lat, lon], {
        radius: isDta ? 7.5 : 5,
        color: "#ffffff",
        weight: 1.5,
        fillColor: isDta ? "#0f766e" : "#0284c7",
        fillOpacity: 0.92,
      });
      m.bindPopup(`
        <div class="pop-title">${p.id} &mdash; ${p.nama}</div>
        <div class="pop-meta">
          <span class="pop-k">Kategori</span><span>${p.kategori}</span>
          <span class="pop-k">Kabupaten</span><span>${p.kabupaten}</span>
          <span class="pop-k">WGS84</span><span class="pop-v">${lat.toFixed(5)}, ${lon.toFixed(5)}</span>
          <span class="pop-k">UTM 47N</span><span class="pop-v">${FMT(p.x_utm47, 1)} E, ${FMT(p.y_utm47, 1)} N</span>
          <span class="pop-k">EPSG:6933</span><span class="pop-v">${FMT(p.x_epsg6933, 0)}, ${FMT(p.y_epsg6933, 0)}</span>
          <span class="pop-k">DEM GLO-90</span><span class="pop-v">${FMT(p.elevasi_mdpl, 1)} m dpl</span>
          <span class="pop-k">Residu GCP</span><span class="pop-v">${FMT(p.error_radial_m, 3)} m (${p.sumber_ref})</span>
        </div>
      `);
      m.addTo(lyrPts);
    });
  }

  function renderPolygons() {
    lyrPoly.clearLayers();
    ((B.tutupan && B.tutupan.features) || []).forEach((f) => {
      const p = f.properties;
      const kat = (p.kategori || "").toLowerCase();
      let color = "#15803d";
      if (kat.includes("danau") || kat.includes("permukiman") || kat.includes("air")) color = "#0284c7";
      else if (kat.includes("kebun") || kat.includes("tani")) color = "#d97706";
      const layer = L.geoJSON(f, {
        style: { color, weight: 1.4, fillColor: color, fillOpacity: 0.24 },
      });
      layer.bindPopup(`
        <div class="pop-title">${p.nama || p.id}</div>
        <div class="pop-meta">
          <span class="pop-k">Kelas</span><span>${p.kategori || "-"}</span>
          <span class="pop-k">Luas</span><span class="pop-v">${FMT(p.luas_ha || 0, 2)} ha</span>
          <span class="pop-k">Sumber</span><span>${p.sumber || "OSM / GFW"}</span>
        </div>
      `);
      layer.addTo(lyrPoly);
    });
  }

  function renderCorridors() {
    lyrRoad.clearLayers();
    ((B.koridor && B.koridor.features) || []).forEach((f) => {
      const p = f.properties;
      const layer = L.geoJSON(f, {
        style: { color: "#c2410c", weight: 3.2, opacity: 0.85 },
      });
      layer.bindPopup(`
        <div class="pop-title">${p.id} &mdash; ${p.nama}</div>
        <div class="pop-meta">
          <span class="pop-k">Zona Tekanan</span><span>${p.zona}</span>
          <span class="pop-k">Panjang OSRM</span><span class="pop-v">${FMT(p.panjang_km, 2)} km</span>
        </div>
      `);
      layer.addTo(lyrRoad);
    });
  }

  function renderGeodesy() {
    lyrGeo.clearLayers();
    ((B.geodesi && B.geodesi.features) || []).forEach((f) => {
      const p = f.properties;
      const isVec = p.jenis === "Vektor Residu GCP";
      if (isVec && !residualOn) return;
      const layer = L.geoJSON(f, {
        style: {
          color: isVec ? "#e11d48" : "#0284c7",
          weight: isVec ? 2.4 : 2.0,
          dashArray: isVec ? null : "6 5",
        },
      });
      layer.bindPopup(`
        <div class="pop-title">${p.nama}</div>
        <div class="pop-meta">
          <span class="pop-k">Jenis</span><span>${p.jenis}</span>
          ${p.error_radial_m != null ? `<span class="pop-k">Residu 2D</span><span class="pop-v">${FMT(p.error_radial_m, 3)} m (dx=${p.dx_m}, dy=${p.dy_m})</span>` : ""}
          ${p.keterangan ? `<span class="pop-k">Catatan</span><span>${p.keterangan}</span>` : ""}
        </div>
      `);
      layer.addTo(lyrGeo);
    });
  }

  function renderSamples() {
    lyrSamp.clearLayers();
    ((B.sampel && B.sampel.features) || []).forEach((f) => {
      const p = f.properties;
      const layer = L.geoJSON(f, {
        style: {
          color: p.sesuai ? "#16a34a" : "#e11d48",
          weight: 2,
          fillColor: p.sesuai ? "#22c55e" : "#f43f5e",
          fillOpacity: 0.45,
        },
      });
      layer.bindPopup(`
        <div class="pop-title">Sampel ${p.id} (${p.sesuai ? "Sesuai Referensi" : "Selisih Kelas"})</div>
        <div class="pop-meta">
          <span class="pop-k">Kelas Peta</span><span>${p.kelas_peta}</span>
          <span class="pop-k">Kelas Ref</span><span>${p.kelas_ref}</span>
          <span class="pop-k">Sumber Ref</span><span>${p.sumber_ref}</span>
        </div>
      `);
      layer.addTo(lyrSamp);
    });
  }

  function updateGfwTiles() {
    const show = $("lyr-gfw").checked;
    const yr = Number($("gfw-year").value);
    const mode = $("gfw-mode").value;
    $("gfw-year-val").textContent = yr;

    const row = ((B.hansenSeries || []).find((r) => r.tahun === yr)) || {
      tahun: yr, kehilangan_tahunan_ha: 0, kehilangan_kumulatif_ha: 0, sisa_kanopi_ha: 380574.36,
    };

    const sumEl = $("live-period-summary");
    if (yr === 2000) {
      sumEl.innerHTML = `<strong>Tahun 2000 (Baseline Acuan)</strong><span>Kanopi &ge; 30%: ${FMT(row.sisa_kanopi_ha)} ha (belum ada kehilangan 2001+)</span>`;
      $("chart-selected-info").textContent = `2000: Baseline 380.574,36 ha`;
    } else if (mode === "cumulative") {
      sumEl.innerHTML = `<strong>2001&ndash;${yr} (Kumulatif)</strong><span>Hilang: ${FMT(row.kehilangan_kumulatif_ha)} ha | Tersisa: ${FMT(row.sisa_kanopi_ha)} ha</span>`;
      $("chart-selected-info").textContent = `2001-${yr}: ${FMT(row.kehilangan_kumulatif_ha)} ha kumulatif`;
    } else {
      sumEl.innerHTML = `<strong>Tahun Tunggal ${yr}</strong><span>Hilang tahun ini: ${FMT(row.kehilangan_tahunan_ha)} ha | Kumulatif: ${FMT(row.kehilangan_kumulatif_ha)} ha</span>`;
      $("chart-selected-info").textContent = `${yr}: ${FMT(row.kehilangan_tahunan_ha)} ha/thn`;
    }

    if (gfwLayer) {
      map.removeLayer(gfwLayer);
      gfwLayer = null;
    }
    if (show && yr >= 2001) {
      const start = mode === "cumulative" ? 2001 : yr;
      const url = `https://tiles.globalforestwatch.org/umd_tree_cover_loss/v1.12/dynamic/{z}/{x}/{y}.png?start_year=${start}&end_year=${yr}&render_type=true_color&tree_cover_density_threshold=30`;
      gfwLayer = L.tileLayer(url, {
        minZoom: 3, maxZoom: 12, maxNativeZoom: 12, opacity: 0.82,
        attribution: "Hansen / UMD / Google / NASA via Global Forest Watch v1.12",
      }).addTo(map);
      gfwLayer.on("tileload", () => {
        $("gfw-status").textContent = `Basemap: OpenStreetMap Online | GFW ${start}-${yr} aktif`;
      });
    } else {
      $("gfw-status").textContent = show ? "Baseline Tahun 2000 aktif (tanpa overlay kehilangan 2001+)" : "Layer GFW disembunyikan";
    }
    renderHansenChart(yr);
  }

  $("search-input").addEventListener("input", renderPoints);
  kabSel.addEventListener("change", renderPoints);
  $("gfw-year").addEventListener("input", updateGfwTiles);
  $("gfw-mode").addEventListener("change", updateGfwTiles);
  $("lyr-gfw").addEventListener("change", updateGfwTiles);
  $("btn-fit-toba").addEventListener("click", () => map.fitBounds(TOBA_BOUNDS, { padding: [20, 20] }));
  $("btn-toggle-residuals").addEventListener("click", (e) => {
    residualOn = !residualOn;
    e.target.textContent = residualOn ? "Sembunyikan Vektor Residu" : "Vektor Residu";
    e.target.classList.toggle("active", residualOn);
    renderGeodesy();
  });

  // Mouse coordinate tracker -> WGS84 + UTM 47N
  function toUtmZone(latDeg, lonDeg) {
    const zone = Math.floor((lonDeg + 180) / 6) + 1;
    const a = 6378137.0, f = 1 / 298.257223563, e2 = 2 * f - f * f, ep2 = e2 / (1 - e2), k0 = 0.9996;
    const lon0 = (((zone - 1) * 6 - 180 + 3) * Math.PI) / 180;
    const lat = (latDeg * Math.PI) / 180, lon = (lonDeg * Math.PI) / 180;
    const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    const T = Math.tan(lat) ** 2, C = ep2 * Math.cos(lat) ** 2, A = Math.cos(lat) * (lon - lon0);
    const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64) * lat - ((3 * e2) / 8 + (3 * e2 ** 2) / 32) * Math.sin(2 * lat) + ((15 * e2 ** 2) / 256) * Math.sin(4 * lat));
    const x = 500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C) * A ** 5) / 120);
    const y = k0 * (M + N * Math.tan(lat) * ((A ** 2) / 2 + ((5 - T + 9 * C) * A ** 4) / 24));
    const kLocal = k0 * (1 + (Math.cos(lat) * (lon - lon0)) ** 2 / 2);
    return { zone, e: x, n: y, k: kLocal };
  }

  map.on("mousemove", (ev) => {
    const u = toUtmZone(ev.latlng.lat, ev.latlng.lng);
    $("cursor-coords").textContent = `Lintang: ${ev.latlng.lat.toFixed(4)} | Bujur: ${ev.latlng.lng.toFixed(4)} | UTM ${u.zone}N: ${FMT(u.e, 1)} E, ${FMT(u.n, 1)} N`;
  });

  // =========================================================================
  // 3. INTERACTIVE GIS ANALYSIS TOOLS (k7)
  // =========================================================================
  let activeTool = null;
  let measurePts = [];
  const addedSurveyPts = [];

  function setTool(toolName) {
    activeTool = activeTool === toolName ? null : toolName;
    ["tool-dist", "tool-area", "tool-buffer", "tool-addpt"].forEach((id) => {
      $(id).classList.toggle("active", id === `tool-${activeTool}`);
    });
    if (activeTool === "dist") {
      measurePts = [];
      $("tool-readout").textContent = "Mode Ukur Jarak (Haversine): Klik beberapa titik berurutan pada peta untuk menghitung total jarak.";
    } else if (activeTool === "area") {
      measurePts = [];
      $("tool-readout").textContent = "Mode Ukur Luas (Spherical Shoelace): Klik minimal 3 titik simpul untuk membentuk poligon luas.";
    } else if (activeTool === "buffer") {
      $("tool-readout").textContent = `Mode Buffer Geodesik: Klik lokasi mana saja di peta untuk membuat zona penyangga radius ${$("buffer-radius-sel").value} m.`;
    } else if (activeTool === "addpt") {
      $("tool-readout").textContent = "Mode Tambah Titik Survei: Klik peta untuk menempatkan pin pengamatan lapangan baru (dapat diekspor sebagai GeoJSON).";
    } else {
      $("tool-readout").textContent = "Mode Inspeksi Aktif: Klik stasiun, koridor jalan, atau poligon peta untuk membaca metadata geospasial.";
    }
  }

  function haversineDist(a, b) {
    const R = 6371000;
    const p1 = (a.lat * Math.PI) / 180, p2 = (b.lat * Math.PI) / 180;
    const dp = ((b.lat - a.lat) * Math.PI) / 180, dl = ((b.lng - a.lng) * Math.PI) / 180;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function sphericalAreaHa(latlngs) {
    if (latlngs.length < 3) return 0;
    const R = 6371000;
    const lat0 = (latlngs.reduce((s, p) => s + p.lat, 0) / latlngs.length) * (Math.PI / 180);
    const pts = latlngs.map((p) => [R * ((p.lng * Math.PI) / 180) * Math.cos(lat0), R * ((p.lat * Math.PI) / 180)]);
    let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      acc += x1 * y2 - x2 * y1;
    }
    return Math.abs(acc) / 2 / 10000;
  }

  $("tool-dist").addEventListener("click", () => setTool("dist"));
  $("tool-area").addEventListener("click", () => setTool("area"));
  $("tool-buffer").addEventListener("click", () => setTool("buffer"));
  $("tool-addpt").addEventListener("click", () => setTool("addpt"));
  $("tool-clear").addEventListener("click", () => {
    measurePts = [];
    lyrMeasure.clearLayers();
    $("tool-readout").textContent = "Pengukuran dibersihkan.";
  });
  $("tool-locate").addEventListener("click", () => {
    $("tool-readout").textContent = "Mendeteksi lokasi GPS/browser pengguna...";
    map.locate({ setView: true, maxZoom: 14 });
  });
  map.on("locationfound", (e) => {
    L.circleMarker(e.latlng, { radius: 8, color: "#fff", fillColor: "#0284c7", fillOpacity: 1 })
      .bindPopup(`Lokasi Anda: ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)} (akurasi ~${Math.round(e.accuracy)} m)`)
      .addTo(lyrMeasure).openPopup();
    $("tool-readout").textContent = `Lokasi terdeteksi di ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}.`;
  });
  map.on("locationerror", () => {
    $("tool-readout").textContent = "Izin geolokasi tidak tersedia di lingkungan ini; gunakan koordinat simulasi atau klik peta.";
  });

  $("tool-export-pts").addEventListener("click", () => {
    const fc = { type: "FeatureCollection", features: addedSurveyPts };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "titik_survei_pengguna_toba.geojson";
    a.click();
    $("tool-readout").textContent = `Berhasil mengekspor ${addedSurveyPts.length} titik survei pengguna ke GeoJSON.`;
  });

  map.on("click", (ev) => {
    if (!activeTool) return;
    if (activeTool === "dist") {
      measurePts.push(ev.latlng);
      lyrMeasure.clearLayers();
      measurePts.forEach((pt) => L.circleMarker(pt, { radius: 4.5, color: "#0f766e", fillColor: "#fff", fillOpacity: 1 }).addTo(lyrMeasure));
      if (measurePts.length >= 2) {
        L.polyline(measurePts, { color: "#0f766e", weight: 3, dashArray: "5 4" }).addTo(lyrMeasure);
        let d = 0;
        for (let i = 1; i < measurePts.length; i++) d += haversineDist(measurePts[i - 1], measurePts[i]);
        $("tool-readout").textContent = `Total Jarak Haversine (${measurePts.length} titik): ${FMT(d, 1)} m (${FMT(d / 1000, 3)} km).`;
      }
    } else if (activeTool === "area") {
      measurePts.push(ev.latlng);
      lyrMeasure.clearLayers();
      measurePts.forEach((pt) => L.circleMarker(pt, { radius: 4.5, color: "#d97706", fillColor: "#fff", fillOpacity: 1 }).addTo(lyrMeasure));
      if (measurePts.length >= 3) {
        L.polygon(measurePts, { color: "#d97706", weight: 2.5, fillColor: "#f59e0b", fillOpacity: 0.25 }).addTo(lyrMeasure);
        const ha = sphericalAreaHa(measurePts);
        $("tool-readout").textContent = `Luas Spherical Shoelace (${measurePts.length} simpul): ${FMT(ha * 10000, 1)} m2 (${FMT(ha, 2)} ha).`;
      }
    } else if (activeTool === "buffer") {
      const r = Number($("buffer-radius-sel").value);
      lyrMeasure.clearLayers();
      L.circle(ev.latlng, { radius: r, color: "#0284c7", weight: 2, fillColor: "#38bdf8", fillOpacity: 0.22 }).addTo(lyrMeasure);
      L.circleMarker(ev.latlng, { radius: 4, color: "#0369a1" }).addTo(lyrMeasure);
      const areaHa = (Math.PI * r * r) / 10000;
      $("tool-readout").textContent = `Buffer Geodesik Radius ${FMT(r, 0)} m di (${ev.latlng.lat.toFixed(4)}, ${ev.latlng.lng.toFixed(4)}) -> Luas zona: ${FMT(areaHa, 2)} ha.`;
    } else if (activeTool === "addpt") {
      const idx = addedSurveyPts.length + 1;
      const u = toUtmZone(ev.latlng.lat, ev.latlng.lng);
      const feat = {
        type: "Feature",
        properties: { id: `USR-${idx}`, waktu: new Date().toISOString(), x_utm47: Math.round(u.e), y_utm47: Math.round(u.n) },
        geometry: { type: "Point", coordinates: [Number(ev.latlng.lng.toFixed(6)), Number(ev.latlng.lat.toFixed(6))] },
      };
      addedSurveyPts.push(feat);
      L.circleMarker(ev.latlng, { radius: 6, color: "#fff", fillColor: "#e11d48", fillOpacity: 0.95 })
        .bindPopup(`<b>Titik Survei ${feat.properties.id}</b><br>WGS84: ${ev.latlng.lat.toFixed(5)}, ${ev.latlng.lng.toFixed(5)}<br>UTM 47N: ${FMT(u.e, 1)} E, ${FMT(u.n, 1)} N`)
        .addTo(lyrUserPts).openPopup();
      $("tool-readout").textContent = `Titik Survei ${feat.properties.id} ditambahkan (${addedSurveyPts.length} titik siap diekspor).`;
    }
  });

  // =========================================================================
  // 4. SVG CHARTS & GEODETIC CALCULATOR
  // =========================================================================
  function renderHansenChart(selectedYear) {
    const rows = (B.hansenSeries || []).filter((r) => r.tahun >= 2001);
    if (!rows.length) return;
    const W = 720, H = 190, padL = 48, padR = 14, padT = 18, padB = 28;
    const maxV = Math.max(...rows.map((r) => r.kehilangan_tahunan_ha));
    const bw = (W - padL - padR) / rows.length;
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:760px;height:auto;display:block">`;
    [0, 2500, 5000, 7500].forEach((tick) => {
      const y = H - padB - ((tick / maxV) * (H - padT - padB));
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2ebe4" stroke-dasharray="3 3"/>`;
      svg += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#526860">${tick}</text>`;
    });
    rows.forEach((r, idx) => {
      const barH = (r.kehilangan_tahunan_ha / maxV) * (H - padT - padB);
      const x = padL + idx * bw + 3;
      const y = H - padB - barH;
      const isSel = r.tahun === selectedYear;
      const fill = isSel ? "#e11d48" : (r.tahun === 2008 ? "#be123c" : "#1e6b62");
      svg += `<rect data-yr="${r.tahun}" x="${x}" y="${y}" width="${Math.max(8, bw - 6)}" height="${barH}" rx="3" fill="${fill}" style="cursor:pointer"><title>${r.tahun}: ${FMT(r.kehilangan_tahunan_ha)} ha</title></rect>`;
      if (idx % 2 === 0 || isSel) {
        svg += `<text x="${x + (bw - 6) / 2}" y="${H - 10}" text-anchor="middle" font-size="9.5" fill="${isSel ? "#9f1239" : "#526860"}" font-weight="${isSel ? "700" : "400"}">${r.tahun}</text>`;
      }
    });
    svg += `</svg>`;
    const wrap = $("hansen-chart-container");
    wrap.innerHTML = svg;
    wrap.querySelectorAll("rect[data-yr]").forEach((el) => {
      el.addEventListener("click", () => {
        $("gfw-year").value = el.dataset.yr;
        updateGfwTiles();
      });
    });
  }

  function updateUtmCalc() {
    const lat = parseFloat($("calc-lat").value) || 2.6525;
    const lon = parseFloat($("calc-lon").value) || 98.8594;
    const u = toUtmZone(lat, lon);
    const areaDistPct = ((u.k * u.k - 1) * 100);
    const eaX = 6378137 * ((lon * Math.PI) / 180) * Math.cos(Math.PI / 6);
    const eaY = 6378137 * Math.sin((lat * Math.PI) / 180) / Math.cos(Math.PI / 6);
    const status = u.zone === 47 ? "Zona 47N (EPSG:32647)" : "Lintas ke Zona 48N (EPSG:32648)!";
    $("utm-calc-output").innerHTML = `
      <div class="calc-kv"><span>Zona UTM Terdeteksi</span><strong>${status}</strong></div>
      <div class="calc-kv"><span>Easting / Northing UTM</span><strong>${FMT(u.e, 2)} E / ${FMT(u.n, 2)} N</strong></div>
      <div class="calc-kv"><span>Grid Equal-Area EPSG:6933</span><strong>${FMT(eaX, 1)}, ${FMT(eaY, 1)} m</strong></div>
      <div class="calc-kv"><span>Faktor Skala k &amp; Distorsi Luas</span><strong>k=${u.k.toFixed(6)} (${areaDistPct >= 0 ? "+" : ""}${areaDistPct.toFixed(4)}%)</strong></div>
    `;
  }
  $("calc-lat").addEventListener("input", updateUtmCalc);
  $("calc-lon").addEventListener("input", updateUtmCalc);
  document.querySelectorAll(".preset-coord").forEach((b) => {
    b.addEventListener("click", () => {
      $("calc-lat").value = b.dataset.lat;
      $("calc-lon").value = b.dataset.lon;
      updateUtmCalc();
    });
  });

  function renderRegencySummary() {
    const byKab = new Map();
    allPts.forEach((f) => {
      const p = f.properties;
      if (!byKab.has(p.kabupaten)) byKab.set(p.kabupaten, { count: 0, mins: p.elevasi_mdpl, maxs: p.elevasi_mdpl, note: p.catatan });
      const cur = byKab.get(p.kabupaten);
      cur.count += 1;
      cur.mins = Math.min(cur.mins, p.elevasi_mdpl);
      cur.maxs = Math.max(cur.maxs, p.elevasi_mdpl);
    });
    const rows = Array.from(byKab.entries()).map(([kab, v]) => `
      <tr>
        <td><strong>${kab}</strong></td>
        <td>${v.count} titik</td>
        <td>${FMT(v.mins, 0)}&ndash;${FMT(v.maxs, 0)} m</td>
        <td>${v.note.slice(0, 88)}...</td>
      </tr>
    `).join("");
    $("regency-summary-body").innerHTML = rows;
  }

  // =========================================================================
  // 5. STAGE 2 SPATIAL DATA QUALITY VISUALIZATIONS
  // =========================================================================
  function renderQualitySection() {
    // 1) Residual Scatter + Error Ellipse SVG
    const W = 380, H = 260, cx = W / 2, cy = H / 2, scale = 92;
    const posM = (B.metrics && B.metrics.posisi) || {};
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:420px;height:auto;background:#fbfdfb;border:1px solid #d7e2d9;border-radius:8px;display:block">`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${1.0 * scale}" fill="none" stroke="#cbd5e1" stroke-dasharray="4 4"/>`;
    svg += `<text x="${cx + 1.0 * scale - 24}" y="${cy - 4}" font-size="9" fill="#64748b">1,0 m</text>`;
    svg += `<line x1="20" y1="${cy}" x2="${W - 20}" y2="${cy}" stroke="#94a3b8"/>`;
    svg += `<line x1="${cx}" y1="15" x2="${cx}" y2="${H - 15}" stroke="#94a3b8"/>`;
    // 95% Error Ellipse
    const aPx = (posM.ellipse_a95_m || 1.07) * scale;
    const bPx = (posM.ellipse_b95_m || 0.94) * scale;
    const theta = -(posM.ellipse_theta_deg || 17.5);
    svg += `<ellipse cx="${cx}" cy="${cy}" rx="${aPx}" ry="${bPx}" transform="rotate(${theta} ${cx} ${cy})" fill="rgba(2,132,199,0.08)" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="5 3"/>`;
    allPts.forEach((f) => {
      const p = f.properties;
      const px = cx + p.dx_m * scale;
      const py = cy - p.dy_m * scale;
      svg += `<circle cx="${px}" cy="${py}" r="3.6" fill="#0f766e" opacity="0.82"><title>${p.id}: dx=${p.dx_m}m, dy=${p.dy_m}m (r=${p.error_radial_m}m)</title></circle>`;
    });
    svg += `<circle cx="${cx + (posM.bias_X_m || 0) * scale}" cy="${cy - (posM.bias_Y_m || 0) * scale}" r="5" fill="#e11d48" stroke="#fff" stroke-width="1.5"/>`;
    svg += `<text x="12" y="20" font-size="10" fill="#182b26" font-weight="700">Sebaran Residu (dx, dy) &amp; Elips 95%</text>`;
    svg += `</svg>`;
    $("residual-scatter-wrap").innerHTML = svg;

    // 2) 4-Class Confusion Matrix Table + PA/UA SVG Bar Chart
    const cls = (B.metrics && B.metrics.klasifikasi) || { classes: [], matrix: [], PA: [], UA: [], OA: 0, Kappa: 0 };
    if (cls.classes.length) {
      let tbl = `<table class="data-table"><thead><tr><th>Peta \\ Referensi</th>`;
      cls.classes.forEach((c) => { tbl += `<th>${c.split(" ")[0]}</th>`; });
      tbl += `<th>UA (%)</th></tr></thead><tbody>`;
      cls.matrix.forEach((row, i) => {
        tbl += `<tr><td><strong>${cls.classes[i].split(" ")[0]}</strong></td>`;
        row.forEach((v, j) => {
          tbl += `<td style="${i === j ? "background:#dcfce7;font-weight:700;color:#166534;" : ""}">${v}</td>`;
        });
        tbl += `<td><strong>${FMT(cls.UA[i] * 100, 1)}%</strong></td></tr>`;
      });
      tbl += `<tr><td><strong>PA (%)</strong></td>${cls.PA.map((p) => `<td><strong>${FMT(p * 100, 1)}%</strong></td>`).join("")}<td>OA ${FMT(cls.OA * 100, 1)}%</td></tr>`;
      tbl += `</tbody></table>`;
      $("confusion-matrix-wrap").innerHTML = tbl;

      // PA vs UA Grouped SVG Bars
      const bw = 420, bh = 155, pl = 38;
      let psvg = `<svg viewBox="0 0 ${bw} ${bh}" style="width:100%;max-width:440px;height:auto;display:block">`;
      cls.classes.forEach((c, i) => {
        const x0 = pl + i * 94;
        const paH = cls.PA[i] * 100;
        const uaH = cls.UA[i] * 100;
        psvg += `<rect x="${x0}" y="${118 - paH}" width="26" height="${paH}" rx="3" fill="#0f766e"><title>PA: ${FMT(paH, 1)}%</title></rect>`;
        psvg += `<rect x="${x0 + 30}" y="${118 - uaH}" width="26" height="${uaH}" rx="3" fill="#d97706"><title>UA: ${FMT(uaH, 1)}%</title></rect>`;
        psvg += `<text x="${x0 + 28}" y="135" text-anchor="middle" font-size="9.5" fill="#182b26">${c.split(" ")[0]}</text>`;
      });
      psvg += `<rect x="40" y="6" width="10" height="10" fill="#0f766e"/><text x="54" y="15" font-size="9.5" fill="#182b26">Producer's Accuracy</text>`;
      psvg += `<rect x="175" y="6" width="10" height="10" fill="#d97706"/><text x="189" y="15" font-size="9.5" fill="#182b26">User's Accuracy</text>`;
      psvg += `</svg>`;
      $("pa-ua-chart-wrap").innerHTML = psvg;
    }

    // 3) 7-Dimension Weighted Spatial Quality Audit
    const dims = [
      ["Akurasi Posisi & Tematik (Bobot 25%)", 25, 92],
      ["Kelengkapan Atribut & Sampel (Bobot 20%)", 20, 97],
      ["Konsistensi Proyeksi & Topologi (Bobot 15%)", 15, 96],
      ["Validitas Aturan Domain Spasial (Bobot 15%)", 15, 94],
      ["Presisi Resolusi Raster/Koordinat (Bobot 10%)", 10, 88],
      ["Ketepatan Waktu Deret 2000-2020 (Bobot 10%)", 10, 91],
      ["Keunikan Identitas & Bebas Duplikasi (Bobot 5%)", 5, 98],
    ];
    let totalScore = 0;
    let html = "";
    dims.forEach(([label, w, score]) => {
      totalScore += (w * score) / 100;
      html += `<div class="audit-row"><div class="audit-row-top"><span>${label}</span><span>${score}/100</span></div><div class="bar-fill-wrap bar-track"><div class="bar-fill" style="width:${score}%"></div></div></div>`;
    });
    html += `<div class="live-period-box" style="background:#dcfce7;border-color:#86efac;"><strong style="color:#166534;">Skor Gabungan 7 Dimensi: ${FMT(totalScore, 1)} / 100</strong><span style="color:#166534;">Status: Memenuhi Standar Operasional Evaluasi Geospasial</span></div>`;
    $("weighted-audit-wrap").innerHTML = html;

    // 4) 52 GCP Table
    $("gcp-tbody").innerHTML = allPts.map((f) => {
      const p = f.properties;
      return `<tr><td><b>${p.id}</b></td><td>${p.nama}</td><td>${p.kabupaten}</td><td>${FMT(p.x_utm47, 2)}</td><td>${FMT(p.y_utm47, 2)}</td><td>${p.dx_m}</td><td>${p.dy_m}</td><td>${FMT(p.error_radial_m, 3)}</td><td>${FMT(p.elevasi_mdpl, 1)}</td></tr>`;
    }).join("");
  }

  // =========================================================================
  // 6. 18 ESSAYS (9 STAGE 1 + 9 STAGE 2)
  // =========================================================================
  const ESSAYS = [
    { stage: "Tahap 1", level: "Mudah", q: "1. Jelaskan arsitektur dasar WebGIS berbasis Leaflet dan peran tile OpenStreetMap online.", a: "Leaflet memisahkan peta dasar (TileLayer Web Mercator EPSG:3857 dari OpenStreetMap/OpenTopoMap/Esri) dengan layer data vektor tematik GeoJSON/CSV di atas DOM/Canvas, sehingga data lokal tetap ringan dan selalu akurat di atas peta jalan terkini." },
    { stage: "Tahap 1", level: "Mudah", q: "2. Mengapa L.control.layers wajib tersedia dalam WebGIS profesional?", a: "Kontrol layer memungkinkan pengguna membandingkan beberapa peta dasar (jalan, topografi, satelit) dan menyalakan-matikan layer tematik sesuai konteks analisis tanpa membebani layar." },
    { stage: "Tahap 1", level: "Mudah", q: "3. Apa fungsi standar popup informatif dan legenda pada studi kasus Danau Toba (SDG 15)?", a: "Popup menyajikan koordinat WGS84, UTM 47N, elevasi DEM, dan residu titik secara langsung saat diklik, sedangkan legenda memastikan makna warna deforestasi dan koridor akses terbaca tanpa ambiguitas." },
    { stage: "Tahap 1", level: "Menengah", q: "4. Bagaimana rumus Haversine mengukur jarak koridor kaldera pada permukaan sferis bumi?", a: "Haversine menghitung sudut sentral dari selisih lintang dan bujur dua titik menggunakan jari-jari bumi R = 6.371.000 m, menghasilkan jarak geodesik bebas distorsi Mercator." },
    { stage: "Tahap 1", level: "Menengah", q: "5. Mengapa perhitungan luas deforestasi 2000-2020 memakai grid equal-area EPSG:6933, bukan Web Mercator?", a: "Web Mercator mengalami pembesaran skala area ke arah lintang sedang/tinggi. Walaupun Toba dekat khatulistiwa, analisis ilmiah mewajibkan proyeksi equal-area (EPSG:6933) agar setiap piksel 30 m konsisten seluas 0,09 ha." },
    { stage: "Tahap 1", level: "Menengah", q: "6. Jelaskan keterkaitan infrastruktur jalan lingkar Samosir & Tele dengan SDG 9 dan tekanan hutan SDG 15.", a: "Peningkatan konektivitas transportasi (SDG 9) mempermudah akses ekonomi warga (SDG 11), namun memerlukan zona penyangga geospasial dan pengawasan sempadan hutan agar tidak memicu alih fungsi lahan di hulu kaldera (SDG 15)." },
    { stage: "Tahap 1", level: "Sukar", q: "7. Bagaimana merancang WebGIS yang responsif pada viewport 375 px tanpa menghilangkan alat ukur?", a: "Dengan menggunakan CSS Grid fleksibel, navigation rail lipat otomatis di layar <= 900 px, scroll horizontal terbatas hanya pada tabel lebar, serta tombol kontrol berukuran sentuh nyaman tanpa elemen melebihi lebar layar." },
    { stage: "Tahap 1", level: "Sukar", q: "8. Mengapa bundle data JavaScript (window.TOBA_BUNDLE) dipilih melengkapi berkas GeoJSON terpisah?", a: "Browser memblokir fetch() ke file lokal (file://) karena kebijakan CORS. Penyematan bundle JS menjamin WebGIS bekerja mulus baik saat dibuka langsung di folder lokal dosen maupun di GitHub Pages online." },
    { stage: "Tahap 1", level: "Sukar", q: "9. Bagaimana desain strategi pemantauan deforestasi lintas zona UTM 47N dan 48N?", a: "Setiap data lokal diidentifikasi CRS asalnya (EPSG:32647 untuk 96-102 BT; EPSG:32648 untuk 102-108 BT), direproyeksikan ke satu grid equal-area EPSG:6933 sebelum mosaik dilakukan, dan tidak boleh menggabungkan dua zona UTM secara paksa." },

    { stage: "Tahap 2", level: "Mudah", q: "10. Jelaskan perbedaan antara kesalahan posisi acak (random error) dan bias sistematis (systematic bias).", a: "Kesalahan acak menyebar simetris di sekitar nilai benar dengan rata-rata mendekati nol (disebabkan limit alat/operator), sedangkan bias sistematis menunjukkan pergeseran searah (misal salah datum) dengan |mean|/RMSE >= 0,3." },
    { stage: "Tahap 2", level: "Mudah", q: "11. Apa arti nilai CE90 = 0,88 m pada peta skala 1:5.000?", a: "CE90 (Circular Error 90%) sebesar 0,88 m berarti 90% dari titik yang diuji di peta menyimpang tidak lebih dari 0,88 m terhadap koordinat referensi GNSS/BIG; ini sangat memenuhi batas SNI 8202 skala 1:5.000 (maksimal 2,50 m)." },
    { stage: "Tahap 2", level: "Mudah", q: "12. Mengapa sampel validasi harus berstrata (stratified random sampling)?", a: "Agar seluruh kondisi medan (pesisir, lereng menengah, dataran tinggi) dan kelas minoritas (area hilang tajuk yang lebih kecil populasinya) tetap terwakili secara adil tanpa bias luas." },
    { stage: "Tahap 2", level: "Menengah", q: "13. Mengapa Overall Accuracy (OA) saja tidak cukup tanpa Cohen's Kappa?", a: "Ketika satu kelas mendominasi peta (misalnya hutan tetap 81%), OA bisa tampak tinggi secara kebetulan. Cohen's Kappa (0,888 pada studi ini) mengoreksi peluang kesepakatan acak (Pe) agar kualitas klasifikasi teruji objektif." },
    { stage: "Tahap 2", level: "Menengah", q: "14. Bedakan kesalahan omisi (Producer's Accuracy) dan kesalahan komisi (User's Accuracy).", a: "PA mengukur probabilitas suatu objek nyata lapangan berhasil dipetakan dengan benar (100% - kesalahan omisi). UA mengukur keandalan kelas pada peta sesuai kondisi lapangan sebenarnya (100% - kesalahan komisi)." },
    { stage: "Tahap 2", level: "Menengah", q: "15. Bagaimana elips kesalahan 95% dibentuk dan ditafsirkan dari 52 residu GCP?", a: "Dihitung melalui dekomposisi nilai eigen matriks kovariansi residu (dx, dy) lalu dikalikan faktor skala chi-kuadrat 2,4477. Sumbu mayor (a = 1,07 m) menunjukkan arah dispersi kesalahan terbesar pada orientasi 17,5 derajat." },
    { stage: "Tahap 2", level: "Sukar", q: "16. Mengapa resampling nearest-neighbour wajib pada raster kategorikal lossyear Hansen?", a: "Karena nilai piksel 1-20 merepresentasikan tahun diskrit kejadian deforestasi. Metode bilinear atau cubic akan mencampur nilai kode tahun antar tetangga dan menghasilkan tahun palsu." },
    { stage: "Tahap 2", level: "Sukar", q: "17. Bagaimana merancang audit kualitas data berbobot 7 dimensi untuk pengambilan keputusan?", a: "Setiap dimensi diberi bobot strategis (Akurasi 25%, Kelengkapan 20%, Konsistensi 15%, Validitas 15%, Presisi 10%, Ketepatan Waktu 10%, Keunikan 5%) sehingga pengambil kebijakan memperoleh skor tunggal terukur sebelum peta dirilis." },
    { stage: "Tahap 2", level: "Sukar", q: "18. Jelaskan keterbatasan produk Hansen v1.12 di hutan tanaman/kemenyan Toba serta solusinya.", a: "Hansen v1.12 menangkap hilangnya tajuk pohon tanpa membedakan panen rotasi kehutanan dengan deforestasi permanen. Solusinya adalah mengombinasikan citra Sentinel-2 multi-musim dan verifikasi poligon perkebunan pada tahun berjalan." },
  ];

  function renderEssays(filter = "ALL") {
    const list = ESSAYS.filter((e) => filter === "ALL" || e.stage === filter);
    $("essays-container").innerHTML = list.map((e) => `
      <details class="essay-card">
        <summary>${e.q}</summary>
        <div class="essay-meta" style="margin-top:6px;">
          <span class="tag-stage">${e.stage}</span>
          <span class="tag-level">Level ${e.level}</span>
        </div>
        <div class="essay-answer">${e.a}</div>
      </details>
    `).join("");
  }
  document.querySelectorAll("#essay-filter-bar .pill-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#essay-filter-bar .pill-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      renderEssays(b.dataset.efilter);
    });
  });

  // =========================================================================
  // 7. KANBAN (9 CARDS), CHECKLIST (10 ITEMS) & QUIZ (13 QUESTIONS)
  // =========================================================================
  const DEFAULT_KANBAN = [
    { id: "k1", title: "Basemap Online OSM & OpenTopoMap", sdg: "SDG 9", status: "done" },
    { id: "k2", title: "52 Stasiun & GCP Kaldera + DEM", sdg: "SDG 15", status: "done" },
    { id: "k3", title: "Koridor Jalan OSRM Lingkar Toba", sdg: "SDG 9", status: "done" },
    { id: "k4", title: "Slider Time-Series GFW 2000-2020", sdg: "SDG 15", status: "done" },
    { id: "k5", title: "Kalkulator Lintas UTM 47N/48N", sdg: "SDG 15", status: "done" },
    { id: "k6", title: "Alat Ukur Jarak, Luas & Buffer", sdg: "SDG 11", status: "done" },
    { id: "k7", title: "Uji Akurasi Posisi CE90 & Elips", sdg: "SDG 15", status: "doing" },
    { id: "k8", title: "Matriks Konfusi 120 Poligon (Kappa)", sdg: "SDG 15", status: "doing" },
    { id: "k9", title: "Publikasi GitHub Pages & Audit 375px", sdg: "SDG 11", status: "todo" },
  ];
  let kanbanState = JSON.parse(localStorage.getItem("atlas_toba_kanban_v1") || "null") || DEFAULT_KANBAN;

  function renderKanban() {
    localStorage.setItem("atlas_toba_kanban_v1", JSON.stringify(kanbanState));
    const cols = [["todo", "Rencana"], ["doing", "Proses"], ["done", "Selesai"]];
    $("kanban-board").innerHTML = cols.map(([key, label]) => `
      <div class="kanban-col">
        <h4>${label}</h4>
        ${kanbanState.filter((c) => c.status === key).map((c) => `
          <div class="k-card">
            <strong>${c.title}</strong>
            <span class="tag-stage">${c.sdg}</span><br>
            <button type="button" data-kmove="${c.id}">Ubah Status</button>
          </div>
        `).join("")}
      </div>
    `).join("");

    // Progress bars per SDG
    const sdgs = ["SDG 9", "SDG 11", "SDG 15"];
    $("kanban-progress-wrap").innerHTML = sdgs.map((s) => {
      const grp = kanbanState.filter((c) => c.sdg === s);
      const done = grp.filter((c) => c.status === "done").length;
      const pct = grp.length ? Math.round((done / grp.length) * 100) : 0;
      return `<div class="audit-row"><div class="audit-row-top"><span>Progres ${s}</span><span>${done}/${grp.length} (${pct}%)</span></div><div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div></div>`;
    }).join("");

    document.querySelectorAll("button[data-kmove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = kanbanState.find((x) => x.id === btn.dataset.kmove);
        const order = ["todo", "doing", "done"];
        card.status = order[(order.indexOf(card.status) + 1) % 3];
        renderKanban();
      });
    });
  }

  const CHECKLIST_ITEMS = [
    "Menetapkan standar kualitas target: CE90 <= 2,50 m, OA >= 85%, Kappa >= 0,80",
    "Menggunakan basemap OpenStreetMap, OpenTopoMap & Esri online (bebas .tif lokal)",
    "Memverifikasi 52 GCP Kaldera Toba dari sumber independen OSM + Copernicus DEM",
    "Menghitung RMSE_X, RMSE_Y, RMSE_2D, CE90, LE90 & Elips Kesalahan 95%",
    "Menguji bias sistematis vs kesalahan acak dengan rasio |mean|/RMSE < 0,30",
    "Memvalidasi 120 poligon berstrata dengan matriks konfusi 4 kelas",
    "Menghitung Producer's Accuracy, User's Accuracy & Cohen's Kappa (0,888)",
    "Menambahkan vektor residu GCP interaktif ke atas peta observatorium",
    "Menyertakan dokumentasi keterbatasan raster Hansen 30 m & rekomendasi",
    "Menyiapkan index.html & .nojekyll di root untuk publikasi GitHub Pages",
  ];
  let chkState = JSON.parse(localStorage.getItem("atlas_toba_chk_v1") || "null") || CHECKLIST_ITEMS.map((_, i) => i < 9);
  function renderChecklist() {
    $("checklist-wrap").innerHTML = CHECKLIST_ITEMS.map((txt, i) => `
      <label class="chk-item">
        <input type="checkbox" data-chk="${i}" ${chkState[i] ? "checked" : ""}>
        <span>${i + 1}. ${txt}</span>
      </label>
    `).join("");
    document.querySelectorAll("input[data-chk]").forEach((el) => {
      el.addEventListener("change", () => {
        chkState[Number(el.dataset.chk)] = el.checked;
        localStorage.setItem("atlas_toba_chk_v1", JSON.stringify(chkState));
      });
    });
  }

  const QUIZ = [
    { q: "1. Proyeksi apa yang digunakan ubin peta dasar OpenStreetMap di Leaflet secara baku?", opts: ["EPSG:4326 Geografis", "EPSG:3857 Web Mercator", "EPSG:6933 Equal-Area"], ans: 1, exp: "Tile XYZ OSM standar disusun menggunakan proyeksi Web Mercator (EPSG:3857)." },
    { q: "2. Pada sistem UTM, batas pemisah antara Zona 47N dan Zona 48N terletak pada garis bujur:", opts: ["99,00 BT", "100,50 BT", "102,00 BT"], ans: 2, exp: "Zona 47N mencakup 96-102 BT; tepat di 102 BT berganti menuju Zona 48N." },
    { q: "3. Proyeksi apa yang wajib dipakai untuk menghitung luas kehilangan hutan multi-temporal agar piksel 30 m tetap 0,09 ha?", opts: ["Equal-Area seperti EPSG:6933", "Web Mercator EPSG:3857", "Lambert Conformal"], ans: 0, exp: "Proyeksi equal-area mempertahankan luasan sejati tanpa pembesaran wilayah." },
    { q: "4. Metode resampling mana yang tepat saat mereproyeksikan band tahun diskrit (lossyear) 1-20?", opts: ["Bicubic", "Bilinear", "Nearest Neighbour"], ans: 2, exp: "Nearest Neighbour menyalin nilai kode tahun utuh tanpa interpolasi rata-rata palsu." },
    { q: "5. Metode antarmuka Leaflet untuk mendeteksi posisi GPS pengguna secara interaktif adalah:", opts: ["map.locate()", "map.fitBounds()", "L.control.scale()"], ans: 0, exp: "map.locate() memanggil Geolocation API peramban." },
    { q: "6. Rumus standar SNI untuk menghitung Circular Error 90% (CE90) dari RMSE horizontal 2D adalah:", opts: ["1,2100 x RMSE_2D", "1,5175 x RMSE_2D", "2,4477 x RMSE_2D"], ans: 1, exp: "Berdasarkan distribusi normal bivariat horizontal, CE90 = 1,5175 x RMSE_2D." },
    { q: "7. Jika |mean(dx)| / RMSE_x bernilai 0,119 (< 0,30), kesimpulan audit kesalahannya adalah:", opts: ["Kesalahan didominasi variasi acak tanpa bias datum", "Terdapat pergeseran datum sistematis parah", "Sampel wajib dibuang"], ans: 0, exp: "Rasio di bawah 0,30 menandakan rata-rata error dekat nol sehingga kesalahan bersifat acak." },
    { q: "8. Mengapa Cohen's Kappa dianggap lebih ketat daripada Overall Accuracy (OA)?", opts: ["Mengabaikan diagonal utama", "Mengoreksi peluang kesepakatan acak (Pe) akibat ketimpangan proporsi kelas", "Hanya memakai 10 titik"], ans: 1, exp: "Kappa = (Po - Pe)/(1 - Pe) menyisihkan kebetulan statistik." },
    { q: "9. Berapakah skala faktor k pada meridian sentral UTM Zona 47N (99 BT)?", opts: ["1,0000", "0,9996", "0,9990"], ans: 1, exp: "Standar faktor skala pada meridian sentral setiap zona UTM adalah 0,9996." },
    { q: "10. Nilai Cohen's Kappa 0,888 menurut skala Landis & Koch (1977) masuk kategori:", opts: ["Sedang (Moderate)", "Tinggi (Substantial)", "Hampir Sempurna (Almost Perfect)"], ans: 2, exp: "Rentang 0,81 - 1,00 tergolong Almost Perfect." },
    { q: "11. Producer's Accuracy (PA) secara langsung mencerminkan pengendalian terhadap jenis kesalahan:", opts: ["Kesalahan Omisi (Omission Error)", "Kesalahan Komisi (Commission Error)", "Kesalahan Atribut Teks"], ans: 0, exp: "PA = 100% - Omission Error." },
    { q: "12. Sumbu mayor dan minor elips kesalahan 95% diperoleh dari:", opts: ["Nilai maksimum |dx|", "Nilai eigen matriks kovariansi residu x faktor 2,4477", "Selisih luas polygon"], ans: 1, exp: "Akar nilai eigen adalah simpangan baku sepanjang sumbu utama, dikalikan sqrt(5,991)." },
    { q: "13. Dimensi Audit Kualitas Spasial yang diberi bobot terbesar (25%) pada evaluasi proyek ini adalah:", opts: ["Keunikan Identitas", "Akurasi (Posisi & Klasifikasi)", "Ketepatan Waktu"], ans: 1, exp: "Akurasi posisi dan tematik menjadi tulang punggung keabsahan peta (bobot 25%)." },
  ];

  function renderQuiz() {
    $("quiz-container").innerHTML = QUIZ.map((item, idx) => `
      <div class="q-card" data-qi="${idx}">
        <h4>${item.q}</h4>
        ${item.opts.map((opt, oi) => `
          <label class="q-opt"><input type="radio" name="q_${idx}" value="${oi}"><span>${opt}</span></label>
        `).join("")}
        <div class="q-feedback" id="qfb_${idx}"></div>
      </div>
    `).join("");
  }

  $("btn-grade-quiz").addEventListener("click", () => {
    let right = 0;
    QUIZ.forEach((item, idx) => {
      const checked = document.querySelector(`input[name="q_${idx}"]:checked`);
      const fb = $(`qfb_${idx}`);
      if (checked && Number(checked.value) === item.ans) {
        right++;
        fb.className = "q-feedback ok";
        fb.textContent = `Benar. ${item.exp}`;
      } else {
        fb.className = "q-feedback err";
        fb.textContent = `Kurang tepat. ${item.exp}`;
      }
    });
    const score = Math.round((right / QUIZ.length) * 100);
    $("quiz-score-badge").className = score >= 80 ? "badge-pass" : "badge-neutral";
    $("quiz-score-badge").textContent = `Skor: ${right}/${QUIZ.length} (${score}%)`;
  });
  $("btn-reset-quiz").addEventListener("click", () => {
    renderQuiz();
    $("quiz-score-badge").className = "badge-neutral";
    $("quiz-score-badge").textContent = "Belum Dinilai";
  });

  // =========================================================================
  // 8. DOWNLOADS CATALOG
  // =========================================================================
  function renderDownloads() {
    const items = [
      ["Stasiun Pantau & 52 GCP (GeoJSON)", "52 titik koordinat OSM, UTM 47N, EPSG:6933, Copernicus DEM & residu RTK.", "data/stasiun_pantau_toba.geojson"],
      ["Tabel 52 GCP Evaluasi (CSV)", "Berkas input evaluasi posisi GCP Tahap 2 (posisi_gcp_50_toba.csv).", "evaluasi/posisi_gcp_50_toba.csv"],
      ["Tutupan Lahan & Danau Toba (GeoJSON)", "Poligon hutan, kebun, dan perairan kaldera terverifikasi OSM.", "data/tutupan_lahan_toba.geojson"],
      ["Koridor Jalan OSRM Toba (GeoJSON)", "4 jalur jalan lingkar kaldera & akses hulu nyata via OSRM.", "data/koridor_jalan_kaldera_toba.geojson"],
      ["Sampel Validasi 120 Poligon (GeoJSON)", "120 poligon uji 4 kelas lengkap dengan kelas peta & kelas referensi.", "data/sampel_klasifikasi_toba.geojson"],
      ["Matriks Konfusi 120 Poligon (CSV)", "Tabel uji klasifikasi OA 91,7% dan Kappa 0,888.", "evaluasi/kelas_120_toba.csv"],
      ["Deret Luas Hansen 2000-2020 (CSV)", "Rekap tahunan & kumulatif kehilangan tajuk dalam hektar EPSG:6933.", "data/luas_deforestasi_toba_2000_2020.csv"],
      ["Simbologi QGIS (.qml)", "Gaya layer siap impor ke QGIS Desktop 3.34+.", "data/style_qgis_toba.qml"],
      ["Proyek QGIS Atlas Toba (.qgz)", "Buka qgis/Atlas-Toba-SDG15.qgz di QGIS Desktop (OSM Online + GPKG).", "qgis/Atlas-Toba-SDG15.qgz"],
    ];
    $("downloads-grid").innerHTML = items.map(([t, d, href]) => `
      <div class="dl-card">
        <div><h4>${t}</h4><p>${d}</p></div>
        <a class="dl-link" href="${href}" download>Unduh Berkas</a>
      </div>
    `).join("");
  }

  // =========================================================================
  // INIT ALL
  // =========================================================================
  renderPoints();
  renderPolygons();
  renderCorridors();
  renderGeodesy();
  renderSamples();
  updateGfwTiles();
  updateUtmCalc();
  renderRegencySummary();
  renderQualitySection();
  renderEssays("ALL");
  renderKanban();
  renderChecklist();
  renderQuiz();
  renderDownloads();
})();
