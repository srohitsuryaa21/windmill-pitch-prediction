"""Train the notebook's own models and export them for the browser demo.

Run from the repository root: python demo/export.py
"""
import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import numpy as np

HERE = Path(__file__).parent
cells = json.loads((HERE.parent / "windmill_pitch_prediction.ipynb").read_text(encoding="utf-8"))["cells"]
env = {"display": lambda *a: None}
for i in (2, 4, 12, 14, 15, 16, 18):          # imports, data, features, split, three models
    exec("".join(cells[i]["source"]), env)

ORDER = env["FEATURE_COLS"]


def trees(model):
    raw = json.loads(model.get_booster().save_raw("json"))["learner"]
    base = raw["learner_model_param"]["base_score"].strip("[]")
    out = raw["gradient_booster"]["model"]["trees"]
    starts, cond, feat, left, right = [], [], [], [], []
    for t in out:
        starts.append(len(cond))
        cond += t["split_conditions"]
        feat += t["split_indices"]
        left += t["left_children"]
        right += t["right_children"]
    return float(base), starts, cond, feat, left, right


blob, meta = b"", {}
for name, model in (("xgb", env["xgb"]), ("corrector", env["corrector"])):
    base, starts, cond, feat, left, right = trees(model)
    meta[name] = {"base": base, "starts": starts, "nodes": len(cond), "offset": len(blob)}
    blob += np.asarray(cond, "<f4").tobytes() + np.asarray(left, "<i2").tobytes()
    blob += np.asarray(right, "<i2").tobytes() + np.asarray(feat, "<u1").tobytes()
    blob += b"\0" * (-len(blob) % 4)
(HERE / "trees.bin").write_bytes(blob)

# Four unseen days from the test set, with the 40 readings before them for the lags.
test = env["X_test"].index
frame = env["df_raw"][env["df_raw"].turbine_id == "Turbine_3"]
start = frame.index.get_loc(test[0]) + 6000
part = frame.iloc[start - 40:start + 432]
feats = env["df_feat"][env["df_feat"].turbine_id == "Turbine_3"].loc[part.index[40:]]
X = feats[ORDER]
lr = env["lr"].predict(env["scaler"].transform(X))
xgb = env["xgb"].predict(X)
ada = xgb + env["corrector"].predict(X)
data = {
    "features": ORDER, "start": str(part.index[0]), "warmup": 40, **meta, "maxWind": float(env["X_train"].wind_speed.max()),
    "linear": {"mean": env["scaler"].mean_.tolist(), "scale": env["scaler"].scale_.tolist(),
               "coef": env["lr"].coef_.tolist(), "intercept": float(env["lr"].intercept_)},
    "series": {k: part[k].tolist() for k in
               ("wind_speed", "temperature", "rotor_rpm", "pitch_angle", "optimal_pitch", "power_output_kw")},
    "scores": {k: [float(env[f"{m}_{s}"]) for m in ("mae", "rmse", "r2", "mape")]
               for k, s in (("linear", "lr"), ("xgb", "xgb"), ("adaptive", "ada"))},
}
(HERE / "data.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
(HERE / "expected.json").write_text(json.dumps(
    {"linear": lr.tolist(), "xgb": xgb.astype(float).tolist(), "adaptive": ada.astype(float).tolist()}), encoding="utf-8")
print(data["scores"], len(blob))
