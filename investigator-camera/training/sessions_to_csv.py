"""تحويل ملفات JSON المصدّرة من الموقع (زر «تنزيل JSON» أو «نسخ بيانات الجلسة») إلى نفس صيغة windows.csv.
كل ملف = شخص واحد (subject = اسم الملف) ما لم تحدد --subject.

التسمية (label) اختيارية:
  --label-map neutral=0,provocative=1   تسمية تقريبية حسب نوع السؤال (للمعايرة فقط، ليست حقيقة)
  --labels labels.csv                    بالأعمدة subject,question_id,label لتسميات يدوية لكل سؤال

    python sessions_to_csv.py session-*.json -o team.csv --label-map neutral=0,provocative=1
"""
import argparse, csv, json, os
from features import KEYS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+"); ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--subject"); ap.add_argument("--label-map", default=""); ap.add_argument("--labels")
    a = ap.parse_args()
    lmap = dict(x.split("=") for x in a.label_map.split(",") if "=" in x)
    manual = {}
    if a.labels:
        with open(a.labels, encoding="utf-8") as f:
            for r in csv.DictReader(f): manual[(r["subject"], str(r["question_id"]))] = r["label"]
    n = 0
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "segment", "qtype", "label", "t0", "t1"] + KEYS); w.writeheader()
        for path in a.files:
            s = json.load(open(path, encoding="utf-8"))
            subj = a.subject or os.path.splitext(os.path.basename(path))[0]
            for win in s["windows"]:
                if win.get("q") is None: continue
                qt = win["phase"]
                lab = manual.get((subj, str(win["q"])), lmap.get(qt, ""))
                w.writerow({"subject": subj, "segment": f"q{win['q']}", "qtype": qt, "label": lab,
                            "t0": round(win["t0"], 2), "t1": round(win["t1"], 2), **{k: win["f"].get(k, "") for k in KEYS}})
                n += 1
    print(f"{n} نافذة → {a.out}")


if __name__ == "__main__":
    main()
