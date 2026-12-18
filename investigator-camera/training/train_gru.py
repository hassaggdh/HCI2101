"""الإصدار الثاني (اختياري): GRU صغير على تسلسل نوافذ كل سؤال، مع embedding لنوع السؤال.
يُعتمد فقط إن تحسّن تقييم leave-one-subject-out مقارنة بـ train.py.

    pip install torch pandas scikit-learn onnx
    python train_gru.py stressid.csv --epochs 30 --out gru.onnx

المدخل نفس windows.csv. كل تسلسل = نوافذ مقطع واحد (segment) لشخص واحد، والتسمية = تسمية المقطع.
ملاحظة: الموقع حالياً يشغّل نماذج النوافذ المفردة (train.py). تشغيل GRU في المتصفح يحتاج إضافة ذاكرة للنوافذ السابقة.
"""
import argparse
import numpy as np, pandas as pd
from sklearn.model_selection import LeaveOneGroupOut, GroupKFold
from sklearn.metrics import roc_auc_score
from features import KEYS, QTYPES
from train import normalize


def sequences(df, max_len=60):
    X, Q, L, Y, G = [], [], [], [], []
    for (s, seg), g in df.groupby(["subject", "segment"]):
        g = g.sort_values("t0")
        x = g[KEYS].astype(float).fillna(0.0).values[:max_len]
        pad = np.zeros((max_len, len(KEYS)), np.float32); pad[: len(x)] = x
        X.append(pad); L.append(len(x)); Q.append(QTYPES.index(g.qtype.iloc[0])); Y.append(int(g.label.iloc[0])); G.append(s)
    return np.stack(X).astype(np.float32), np.array(Q), np.array(L), np.array(Y), np.array(G)


def build(torch, n_feat, hidden=32):
    nn = torch.nn
    class Net(nn.Module):
        def __init__(s):
            super().__init__(); s.q = nn.Embedding(len(QTYPES), 4); s.gru = nn.GRU(n_feat + 4, hidden, batch_first=True); s.out = nn.Linear(hidden, 1)
        def forward(s, x, q):
            e = s.q(q).unsqueeze(1).expand(-1, x.shape[1], -1)
            h, _ = s.gru(torch.cat([x, e], -1))
            return torch.sigmoid(s.out(h.mean(1))).squeeze(-1)
    return Net()


def fit(torch, X, Q, Y, epochs):
    net = build(torch, X.shape[2]); opt = torch.optim.Adam(net.parameters(), 1e-3, weight_decay=1e-4)
    x, q, y = torch.tensor(X), torch.tensor(Q), torch.tensor(Y, dtype=torch.float32)
    w = torch.where(y > 0.5, (1 - y.mean()) / y.mean().clamp(min=1e-3), torch.ones_like(y))
    for _ in range(epochs):
        net.train(); opt.zero_grad(); loss = (torch.nn.functional.binary_cross_entropy(net(x, q), y, reduction="none") * w).mean(); loss.backward(); opt.step()
    return net


def main():
    import torch
    ap = argparse.ArgumentParser(); ap.add_argument("csv"); ap.add_argument("--epochs", type=int, default=30); ap.add_argument("--out", default="gru.onnx")
    a = ap.parse_args()
    df = normalize(pd.read_csv(a.csv)); df = df[pd.to_numeric(df.label, errors="coerce").notna()].copy(); df["label"] = df.label.astype(int)
    X, Q, L, Y, G = sequences(df)
    cv = LeaveOneGroupOut() if len(set(G)) <= 40 else GroupKFold(10)
    p = np.zeros(len(Y))
    for tr, te in cv.split(X, Y, G):
        net = fit(torch, X[tr], Q[tr], Y[tr], a.epochs); net.eval()
        with torch.no_grad(): p[te] = net(torch.tensor(X[te]), torch.tensor(Q[te])).numpy()
    print(f"GRU leave-one-subject-out AUC={roc_auc_score(Y, p):.3f} على {len(Y)} مقطع")
    net = fit(torch, X, Q, Y, a.epochs); net.eval()
    torch.onnx.export(net, (torch.tensor(X[:1]), torch.tensor(Q[:1])), a.out, input_names=["x", "qtype"], output_names=["prob"],
                      dynamic_axes={"x": {0: "b", 1: "t"}, "qtype": {0: "b"}}, opset_version=17)
    print("تم التصدير:", a.out)


if __name__ == "__main__":
    main()
