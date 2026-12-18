"""تدريب نموذج «مؤشر التوتر المتعلَّم» على نوافذ الميزات المطبّعة شخصياً، وتصديره إلى ONNX للموقع.

الخطوات:
 1. تطبيع كل شخص على نوافذ أسئلته المحايدة فقط (median/MAD، نفس engine.js). الاستفزازية لا تدخل في الأساس.
 2. نماذج: Logistic Regression و Gradient Boosting (و XGBoost إن كان مثبّتاً).
 3. تقييم leave-one-subject-out: كل شخص يُختبر بنموذج لم يرَ بياناته.
 4. مقارنة مع نوع السؤال كمدخل وبدونه (ablation).
 5. تقييم عبر مجموعة بيانات أخرى بـ --test (مثلاً DOLOS أو Bag-of-Lies) بدون تدريب عليها.
 6. تصدير الأفضل إلى model.onnx و model_meta.json. ضعهما بجانب index.html ليظهر «النموذج المدرّب» في الموقع.

    pip install scikit-learn pandas skl2onnx onnxruntime
    python train.py stressid.csv --out ../            # تدريب وتصدير
    python train.py stressid.csv --test dolos.csv     # قياس عبر مجموعة أخرى
المخرج احتمال «توتر مقارنةً بخط الأساس»، وليس صدقاً أو كذباً.
"""
import argparse, json, os, sys
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import LeaveOneGroupOut, GroupKFold
from sklearn.metrics import roc_auc_score, balanced_accuracy_score, f1_score
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer
from features import KEYS, MIN_SD, QTYPES


def normalize(df):
    """z لكل شخص من نوافذه المحايدة. الأشخاص بدون أسئلة محايدة يُستبعدون."""
    out = []
    for subj, g in df.groupby("subject"):
        base = g[g.qtype == "neutral"]
        if len(base) < 5:
            print(f"تحذير: {subj} بدون خط أساس كافٍ ({len(base)} نافذة) — مستبعد", file=sys.stderr); continue
        z = g.copy()
        for k in KEYS:
            v = pd.to_numeric(base[k], errors="coerce").dropna()
            if len(v) < 5: z[k] = np.nan; continue
            med = v.median(); sd = max((v - med).abs().median() * 1.4826, abs(med) * 0.1, MIN_SD[k])
            z[k] = ((pd.to_numeric(g[k], errors="coerce") - med) / sd).clip(-6, 6)
        out.append(z)
    return pd.concat(out) if out else df.iloc[0:0]


def design(df, use_qtype):
    X = df[KEYS].astype(float).fillna(0.0).values  # القيمة الغائبة = مطابق لخط الأساس
    if use_qtype:
        X = np.hstack([X, np.stack([(df.qtype == t).astype(float).values for t in QTYPES], 1)])
    return X.astype(np.float32)


def models():
    m = {
        "logreg": lambda: make_pipeline(SimpleImputer(strategy="constant", fill_value=0.0), LogisticRegression(max_iter=2000, class_weight="balanced", C=0.5)),
        "gboost": lambda: HistGradientBoostingClassifier(max_depth=3, learning_rate=0.08, max_iter=200, class_weight="balanced"),
    }
    try:
        from xgboost import XGBClassifier
        m["xgboost"] = lambda: XGBClassifier(n_estimators=200, max_depth=3, learning_rate=0.08, subsample=0.8, eval_metric="logloss")
    except ImportError:
        pass
    return m


def scores(y, p):
    r = {"n": int(len(y)), "balanced_acc": float(balanced_accuracy_score(y, p >= 0.5)), "f1": float(f1_score(y, p >= 0.5, zero_division=0))}
    r["auc"] = float(roc_auc_score(y, p)) if len(set(y)) > 1 else float("nan")
    return r


def loso(df, make, use_qtype):
    X, y, g = design(df, use_qtype), df.label.astype(int).values, df.subject.values
    n = len(set(g))
    cv = LeaveOneGroupOut() if n <= 40 else GroupKFold(10)
    p = np.zeros(len(y))
    for tr, te in cv.split(X, y, g):
        if len(set(y[tr])) < 2: p[te] = y[tr].mean(); continue
        m = make().fit(X[tr], y[tr]); p[te] = m.predict_proba(X[te])[:, 1]
    return scores(y, p)


def export(model, name, use_qtype, out_dir, n_feat, info):
    from skl2onnx import to_onnx
    onx = to_onnx(model, np.zeros((1, n_feat), np.float32), options={id(model): {"zipmap": False}} if not hasattr(model, "steps") else {id(model.steps[-1][1]): {"zipmap": False}}, target_opset=15)
    path = os.path.join(out_dir, "model.onnx")
    with open(path, "wb") as f: f.write(onx.SerializeToString())
    meta = {"name": name, "features": KEYS, "qtype": use_qtype, "qtypes": QTYPES, "output": "probabilities", "onnx": "model.onnx",
            "note": "احتمال توتر مقارنة بخط الأساس الشخصي، وليس صدقاً أو كذباً", **info}
    json.dump(meta, open(os.path.join(out_dir, "model_meta.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("train_csv"); ap.add_argument("--test", help="مجموعة أخرى للقياس فقط (cross-dataset)")
    ap.add_argument("--out", default=".", help="مجلد تصدير model.onnx"); ap.add_argument("--no-export", action="store_true")
    a = ap.parse_args()
    df = normalize(pd.read_csv(a.train_csv))
    df = df[pd.to_numeric(df.label, errors="coerce").notna()].copy(); df["label"] = df.label.astype(int)
    print(f"نوافذ: {len(df)} · أشخاص: {df.subject.nunique()} · توتر: {df.label.mean():.0%}")
    res = {}
    for name, make in models().items():
        for uq in (False, True):
            r = loso(df, make, uq); res[(name, uq)] = r
            print(f"{name:8s} نوع السؤال={'نعم' if uq else 'لا '}  AUC={r['auc']:.3f}  BalAcc={r['balanced_acc']:.3f}  F1={r['f1']:.3f}")
    best = max(res, key=lambda k: (np.nan_to_num(res[k]["auc"]), -k[1]))
    print("الأفضل:", best[0], "مع نوع السؤال" if best[1] else "بدون نوع السؤال")
    make = models()[best[0]]
    final = make().fit(design(df, best[1]), df.label.values)
    info = {"loso": res[best], "subjects": int(df.subject.nunique()), "windows": int(len(df))}
    if a.test:
        dt = normalize(pd.read_csv(a.test)); dt = dt[pd.to_numeric(dt.label, errors="coerce").notna()].copy()
        r = scores(dt.label.astype(int).values, final.predict_proba(design(dt, best[1]))[:, 1])
        info["cross_dataset"] = r
        print(f"عبر مجموعة أخرى: AUC={r['auc']:.3f}  BalAcc={r['balanced_acc']:.3f}  (قياس فقط، بدون تدريب عليها)")
    if not a.no_export and best[0] != "xgboost":
        print("تم التصدير:", export(final, best[0], best[1], a.out, design(df.head(1), best[1]).shape[1], info))
    elif best[0] == "xgboost":
        print("لتصدير XGBoost استخدم onnxmltools، أو اختر logreg/gboost للتصدير المباشر")


if __name__ == "__main__":
    main()
