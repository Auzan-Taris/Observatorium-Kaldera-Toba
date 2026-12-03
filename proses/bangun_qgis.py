"""Build clean online-OSM QGIS project for Atlas Toba (SDG 15) without local .tif rasters."""

import os
import sys
from pathlib import Path

from qgis.PyQt.QtCore import QMetaType
from qgis.core import (
    Qgis,
    QgsApplication,
    QgsCoordinateReferenceSystem,
    QgsCoordinateTransform,
    QgsFillSymbol,
    QgsLineSymbol,
    QgsMarkerSymbol,
    QgsProject,
    QgsProviderRegistry,
    QgsRasterLayer,
    QgsRectangle,
    QgsReferencedRectangle,
    QgsVectorFileWriter,
    QgsVectorLayer,
)

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = ROOT / "qgis"
WGS = "EPSG:4326"
UTM47 = "EPSG:32647"

OSM_URL = "https://tile.openstreetmap.de/{z}/{x}/{y}.png"
OSM_CREDIT = "© OpenStreetMap contributors (ODbL)"
TOPO_URL = "https://tile.opentopomap.org/{z}/{x}/{y}.png"
TOPO_CREDIT = "© OpenTopoMap (CC BY-SA 3.0); © OpenStreetMap contributors; SRTM"
GFW_URL = (
    "https://tiles.globalforestwatch.org/umd_tree_cover_loss/v1.12/dynamic/"
    "{z}/{x}/{y}.png?start_year=2001&end_year=2020&render_type=true_color"
    "&tree_cover_density_threshold=30"
)
GFW_CREDIT = "Hansen / UMD / Google / USGS / NASA via Global Forest Watch v1.12"
TOBA_BOUNDS = (98.425, 2.255, 99.160, 2.975)


def add_xyz_layer(project, name, url, attribution, visible, max_zoom):
    registry = QgsProviderRegistry.instance()
    uri = registry.encodeUri(
        "wms",
        {"type": "xyz", "url": url, "zmin": "0", "zmax": str(max_zoom)},
    )
    layer = QgsRasterLayer(uri, name, "wms")
    if not layer.isValid():
        raise RuntimeError(f"XYZ layer invalid: {name}")
    md = layer.metadata()
    md.setTitle(name)
    md.setRights([attribution])
    layer.setMetadata(md)
    project.addMapLayer(layer)
    project.layerTreeRoot().findLayer(layer.id()).setItemVisibilityChecked(visible)
    return layer


def import_geojson_to_gpkg(project, geojson_path, gpkg_path, layer_key, title, visible=True):
    src = QgsVectorLayer(str(geojson_path), title, "ogr")
    if not src.isValid():
        raise RuntimeError(f"Source GeoJSON invalid: {geojson_path}")
    options = QgsVectorFileWriter.SaveVectorOptions()
    options.driverName = "GPKG"
    options.layerName = layer_key
    if gpkg_path.exists():
        options.actionOnExistingFile = QgsVectorFileWriter.CreateOrOverwriteLayer
    res = QgsVectorFileWriter.writeAsVectorFormatV3(
        src, str(gpkg_path), project.transformContext(), options
    )
    if res[0] != QgsVectorFileWriter.NoError:
        raise RuntimeError(f"Failed writing {layer_key}: {res}")
    saved = QgsVectorLayer(f"{gpkg_path}|layername={layer_key}", title, "ogr")
    if not saved.isValid():
        raise RuntimeError(f"Saved GPKG layer invalid: {layer_key}")
    project.addMapLayer(saved)
    project.layerTreeRoot().findLayer(saved.id()).setItemVisibilityChecked(visible)
    return saved


def build_project():
    OUT.mkdir(parents=True, exist_ok=True)
    gpkg = OUT / "Atlas-Toba-SDG15.gpkg"
    qgz = OUT / "Atlas-Toba-SDG15.qgz"
    if gpkg.exists():
        gpkg.unlink()

    proj = QgsProject()
    proj.setTitle("SDG 15 | Observatorium Deforestasi & Geodesi Kaldera Toba (2000-2020)")
    proj.setCrs(QgsCoordinateReferenceSystem(UTM47))
    proj.setFilePathStorage(Qgis.FilePathType.Relative)

    # Order added top-down in QGIS canvas: vectors on top, GFW dynamic loss, OpenTopoMap, OSM bottom base
    pts = import_geojson_to_gpkg(
        proj, DATA / "stasiun_pantau_toba.geojson", gpkg, "stasiun_pantau_toba",
        "Stasiun Pantau & 52 GCP Kaldera Toba (UTM 47N)", True
    )
    pts.renderer().setSymbol(QgsMarkerSymbol.createSimple(
        {"name": "circle", "color": "#0f766e", "outline_color": "#ffffff", "outline_width": "0.45", "size": "3.4"}
    ))

    koridor = import_geojson_to_gpkg(
        proj, DATA / "koridor_jalan_kaldera_toba.geojson", gpkg, "koridor_jalan_kaldera_toba",
        "Koridor Jalan Kaldera Toba (OSRM Nyata)", True
    )
    koridor.renderer().setSymbol(QgsLineSymbol.createSimple(
        {"line_color": "#d97706", "line_width": "0.7"}
    ))

    geodesi = import_geojson_to_gpkg(
        proj, DATA / "batas_geodesi_utm_toba.geojson", gpkg, "batas_geodesi_utm_toba",
        "Kerangka Geodesi UTM 47N/48N & Vektor Residu GCP", True
    )
    geodesi.renderer().setSymbol(QgsLineSymbol.createSimple(
        {"line_color": "#0284c7", "line_style": "dash", "line_width": "0.55"}
    ))

    tutupan = import_geojson_to_gpkg(
        proj, DATA / "tutupan_lahan_toba.geojson", gpkg, "tutupan_lahan_toba",
        "Poligon Tutupan Hutan, Perkebunan & Danau Toba (OSM)", True
    )
    tutupan.renderer().setSymbol(QgsFillSymbol.createSimple(
        {"color": "22,163,74,55", "outline_color": "#15803d", "outline_width": "0.4"}
    ))

    sampel = import_geojson_to_gpkg(
        proj, DATA / "sampel_klasifikasi_toba.geojson", gpkg, "sampel_klasifikasi_toba",
        "Sampel Validasi Klasifikasi (120 Poligon · OA 91.7%)", False
    )
    sampel.renderer().setSymbol(QgsFillSymbol.createSimple(
        {"color": "225,29,72,70", "outline_color": "#be123c", "outline_width": "0.4"}
    ))

    add_xyz_layer(
        proj, "Global Forest Watch | Kehilangan Tutupan Pohon 2001-2020 (Hansen v1.12)",
        GFW_URL, GFW_CREDIT, True, 12
    )
    add_xyz_layer(proj, "OpenTopoMap (Topografi Kaldera)", TOPO_URL, TOPO_CREDIT, False, 17)
    add_xyz_layer(proj, "OpenStreetMap Standar (Peta Dasar Online)", OSM_URL, OSM_CREDIT, True, 19)

    tx = QgsCoordinateTransform(
        QgsCoordinateReferenceSystem(WGS),
        proj.crs(),
        proj.transformContext(),
    )
    extent = tx.transformBoundingBox(QgsRectangle(*TOBA_BOUNDS))
    proj.viewSettings().setDefaultViewExtent(QgsReferencedRectangle(extent, proj.crs()))
    if not proj.write(str(qgz)):
        raise OSError(f"Failed writing QGIS project: {qgz}")

    # Verify reload
    check = QgsProject()
    assert check.read(str(qgz)), "Failed re-reading Atlas-Toba-SDG15.qgz"
    layers = list(check.mapLayers().values())
    assert len(layers) == 8, f"Expected 8 layers, got {len(layers)}"
    assert all(lyr.isValid() for lyr in layers), "One or more layers invalid"
    assert not any(lyr.providerType() == "gdal" for lyr in layers), "Found forbidden local .tif/gdal layer"
    print(f"Verified {qgz.name}: {len(layers)} online/GPKG layers valid, 0 local .tif rasters.")


if __name__ == "__main__":
    app = QgsApplication([], False)
    app.initQgis()
    build_project()
    sys.stdout.flush()
    os._exit(0)
