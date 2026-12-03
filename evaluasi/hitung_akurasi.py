"""Hitung metrik evaluasi kualitas data spasial Kaldera Toba (Stage 2)."""
import csv, json, math
from pathlib import Path

BASE = Path(__file__).resolve().parent
rows = list(csv.DictReader((BASE / "posisi_gcp_50_toba.csv").open(encoding="utf-8-sig")))
cls_rows = list(csv.DictReader((BASE / "kelas_120_toba.csv").open(encoding="utf-8-sig")))
n = len(rows)
rx = math.sqrt(sum(float(r["dx"]) ** 2 for r in rows) / n)
ry = math.sqrt(sum(float(r["dy"]) ** 2 for r in rows) / n)
r2d = math.hypot(rx, ry)
ce90 = 1.5175 * r2d
classes = ["Hutan Kanopi Rapat", "Kehilangan Tajuk / Deforestasi", "Perkebunan & Pertanian", "Permukiman & Badan Air"]
k = len(classes)
idx = {c: i for i, c in enumerate(classes)}
mat = [[0] * k for _ in range(k)]
for r in cls_rows:
    mat[idx[r["kelas_peta"]]][idx[r["kelas_ref"]]] += 1
tot = len(cls_rows)
oa = sum(mat[i][i] for i in range(k)) / tot
pe = sum(sum(mat[i]) * sum(mat[r][i] for r in range(k)) for i in range(k)) / (tot ** 2)
kappa = (oa - pe) / (1.0 - pe)
print(json.dumps({"n_gcp": n, "RMSE_2D_m": round(r2d, 4), "CE90_m": round(ce90, 4), "n_poligon": tot, "OA": round(oa, 4), "Kappa": round(kappa, 4)}, indent=2))
