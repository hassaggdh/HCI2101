"""استخراج ميزات الحركة والوجه والصوت من فيديوهات (StressID أو UBFC-Phys أو تسجيلات الفريق)
بنفس تعريفات الموقع (engine.js و audio.js)، بنوافذ ثانية واحدة.

المدخل: ملف manifest بصيغة CSV بالأعمدة:
    video,subject,segment,qtype,label,start,end
  - qtype: neutral | provocative | investigation  (الأسئلة/المهام المحايدة تُستخدم لخط الأساس)
  - label: 0 = راحة، 1 = توتر (من بيانات المجموعة، مثلاً تقييم التوتر الذاتي في StressID). اتركه فارغاً إن لم يوجد.
  - start,end: بالثواني داخل الفيديو (فارغ = الفيديو كاملاً)

المخرج: CSV بنافذة لكل صف: subject,segment,qtype,label,t0,t1, ثم قيمة كل ميزة (قبل التطبيع).
التطبيع على خط الأساس الشخصي يتم في train.py.

الاستخدام:
    pip install mediapipe numpy pandas
    python extract_video.py manifest.csv windows.csv --fps 10
يتطلب ffmpeg لاستخراج الصوت. أول تشغيل ينزّل نماذج MediaPipe إلى مجلد models/.
"""
import argparse, csv, math, os, subprocess, sys, urllib.request
import numpy as np
from features import KEYS

MODELS = {
    "pose": "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
    "hand": "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task",
    "face": "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
}
SR, HOP, WIN = 16000, 320, 640


# ---------------- الصوت (نفس audio.js) ----------------
def load_audio(path, start=None, end=None):
    cmd = ["ffmpeg", "-v", "error"]
    if start: cmd += ["-ss", str(start)]
    cmd += ["-i", path]
    if end: cmd += ["-t", str(float(end) - float(start or 0))]
    cmd += ["-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    try:
        out = subprocess.run(cmd, capture_output=True, check=True).stdout
    except (subprocess.CalledProcessError, FileNotFoundError):
        return np.zeros(0, np.float32)
    return np.frombuffer(out, np.float32)


def audio_frames(pcm, offset=0.0):
    n = max(0, (len(pcm) - WIN) // HOP + 1)
    out = []
    for k in range(n):
        x = pcm[k * HOP:k * HOP + WIN]
        db = 20 * math.log10(math.sqrt(float(np.mean(x * x))) + 1e-9)
        f0 = 0.0
        if db > -50:
            y = x[: (WIN // 2) * 2].reshape(-1, 2).mean(1)  # 8kHz
            best, lag = 0.0, 0
            for l in range(20, 115):
                a, b = y[:-l], y[l:]
                r = float(np.dot(a, b) / math.sqrt(float(np.dot(a, a) * np.dot(b, b)) + 1e-12))
                if r > best: best, lag = r, l
            if best > 0.55 and lag: f0 = 8000.0 / lag
        out.append((offset + k * HOP / SR, db, f0))
    return out


def speech_mask(frames, floor):
    thr = max(floor + 10, -55)
    raw = [f[1] > thr for f in frames]
    out, hold = list(raw), 0
    for i, r in enumerate(raw):
        if r: hold = 8
        elif hold > 0: out[i] = True; hold -= 1
    return out


def syllables(fr):
    n, last = 0, -1.0
    for i in range(4, len(fr) - 4):
        d = fr[i][1]
        if d > fr[i - 1][1] and d >= fr[i + 1][1]:
            lo = min(fr[j][1] for j in range(i - 4, i + 5) if j != i)
            if d - lo > 3 and fr[i][0] - last > 0.1: n += 1; last = fr[i][0]
    return n


def audio_window(frames, t0, t1, floor):
    fr = [f for f in frames if t0 <= f[0] < t1]
    if len(fr) < 5: return {}
    m = speech_mask(fr, floor)
    sp = [f for f, s in zip(fr, m) if s]
    out = {"talk": len(sp) / len(fr)}
    if len(sp) >= 5:
        out["loud"] = float(np.mean([f[1] for f in sp]))
        v = [f[2] for f in sp if f[2] > 0]
        if len(v) >= 3: out["f0"] = float(np.median(v))
        out["rate"] = syllables(sp) / max(0.2, len(sp) * 0.02)
    return out


# ---------------- الحركة والوجه (نفس engine.js) ----------------
def d2(a, b): return math.hypot(a.x - b.x, a.y - b.y)
def vis(p): return p is not None and (getattr(p, "visibility", None) is None or p.visibility > 0.5)


class FrameFeatures:
    def __init__(self):
        self.prev = None; self.ear = []; self.blinks = []; self.blink_on = False

    def __call__(self, P, F, hands, bs, t):
        out = {}; prev = self.prev
        dt = max(1e-3, t - prev["t"]) if prev else None
        sw = sm = None
        if P and vis(P[11]) and vis(P[12]):
            sw = d2(P[11], P[12]); sm = ((P[11].x + P[12].x) / 2, (P[11].y + P[12].y) / 2); out["lean"] = sw
        scale = sw or (d2(F[234], F[454]) * 2 if F else None)
        if F:
            fw, fh = d2(F[234], F[454]), d2(F[10], F[152])
            ear = (d2(F[159], F[145]) / d2(F[33], F[133]) + d2(F[386], F[374]) / d2(F[362], F[263])) / 2
            self.ear.append((t, ear)); self.ear = [e for e in self.ear if t - e[0] <= 3]
            ref = float(np.median([e[1] for e in self.ear]))
            closed = ear < ref * 0.62
            if closed and not self.blink_on: self.blinks.append(t)
            self.blink_on = closed
            out["yaw"] = abs(F[1].x - (F[234].x + F[454].x) / 2) / fw
            eye_y = (F[33].y + F[263].y) / 2
            out["pitch"] = (F[1].y - eye_y) / max(1e-6, F[152].y - eye_y)
            out["brow"] = ((F[159].y - F[105].y) + (F[386].y - F[334].y)) / 2 / fh
            out["lips"] = d2(F[0], F[17]) / fh
            if prev and prev.get("nose") and scale: out["head"] = d2(F[1], prev["nose"]) / scale / dt
        self.blinks = [b for b in self.blinks if t - b <= 10]
        if F: out["blink"] = len(self.blinks) * 6
        wr = None
        if P and scale:
            wr = [P[i] if vis(P[i]) else None for i in (15, 16)]
            if prev and prev.get("wr"):
                s = n = 0
                for w, pw in zip(wr, prev["wr"]):
                    if w is not None and pw is not None: s += d2(w, pw); n += 1
                if n: out["hands"] = s / n / scale / dt
            nose = F[1] if F else P[0]
            pts = [p for h in hands for p in (h[8], h[4], h[0])] + [w for w in wr if w is not None]
            out["touch"] = 1.0 if any(d2(p, nose) < scale * 0.45 for p in pts) else 0.0
            if prev and prev.get("sm") and sm: out["torso"] = math.hypot(sm[0] - prev["sm"][0], sm[1] - prev["sm"][1]) / scale / dt
        self.prev = {"t": t, "nose": F[1] if F else None, "wr": wr, "sm": sm}
        if bs:
            g = lambda n: bs.get(n, 0.0); avg = lambda a, b: (g(a) + g(b)) / 2
            out.update({
                "bs_browUp": g("browInnerUp") * 0.6 + avg("browOuterUpLeft", "browOuterUpRight") * 0.4,
                "bs_browDown": avg("browDownLeft", "browDownRight"), "bs_eyeWide": avg("eyeWideLeft", "eyeWideRight"),
                "bs_eyeSquint": avg("eyeSquintLeft", "eyeSquintRight"), "bs_mouthPress": avg("mouthPressLeft", "mouthPressRight"),
                "bs_lipRoll": (g("mouthRollLower") + g("mouthRollUpper")) / 2, "bs_frown": avg("mouthFrownLeft", "mouthFrownRight"),
                "bs_smile": avg("mouthSmileLeft", "mouthSmileRight"), "bs_jaw": g("jawOpen"),
            })
        return out


def get_models(folder="models"):
    os.makedirs(folder, exist_ok=True)
    paths = {}
    for k, url in MODELS.items():
        p = os.path.join(folder, os.path.basename(url))
        if not os.path.exists(p):
            print("تنزيل", p, file=sys.stderr); urllib.request.urlretrieve(url, p)
        paths[k] = p
    return paths


def make_landmarkers(paths):
    import mediapipe as mp
    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision as V
    mode = V.RunningMode.VIDEO
    pose = V.PoseLandmarker.create_from_options(V.PoseLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=paths["pose"]), running_mode=mode))
    hand = V.HandLandmarker.create_from_options(V.HandLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=paths["hand"]), running_mode=mode, num_hands=2))
    face = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=paths["face"]), running_mode=mode, num_faces=1, output_face_blendshapes=True))
    return mp, pose, hand, face


def process_segment(row, paths, fps, writer):
    import cv2
    # نماذج جديدة لكل مقطع لأن وضع VIDEO يتطلب توقيتاً متزايداً
    mp, pose, hand, face = make_landmarkers(paths)
    start = float(row.get("start") or 0); end = float(row["end"]) if row.get("end") else None
    cap = cv2.VideoCapture(row["video"])
    vfps = cap.get(cv2.CAP_PROP_FPS) or 30
    cap.set(cv2.CAP_PROP_POS_MSEC, start * 1000)
    step = max(1, round(vfps / fps))
    pcm = load_audio(row["video"], start or None, end)
    afr = audio_frames(pcm, start)
    floor = float(np.quantile([f[1] for f in afr], 0.1)) if afr else -70
    ff = FrameFeatures(); acc, t0, i = {}, None, 0
    base = {"subject": row["subject"], "segment": row.get("segment", ""), "qtype": row["qtype"], "label": row.get("label", "")}

    def flush(t1):
        w = {k: float(np.mean(v)) for k, v in acc.items() if v}
        w.update(audio_window(afr, t0, t1, floor))
        writer.writerow({**base, "t0": round(t0, 2), "t1": round(t1, 2), **{k: w.get(k, "") for k in KEYS}})

    while True:
        ok, frame = cap.read()
        if not ok: break
        t = start + i / vfps; i += 1
        if end and t > end: break
        if (i - 1) % step: continue
        img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        ts = int(t * 1000)
        pr, hr, fr = pose.detect_for_video(img, ts), hand.detect_for_video(img, ts), face.detect_for_video(img, ts)
        P = pr.pose_landmarks[0] if pr.pose_landmarks else None
        F = fr.face_landmarks[0] if fr.face_landmarks else None
        bs = {c.category_name: c.score for c in fr.face_blendshapes[0]} if fr.face_blendshapes else None
        f = ff(P, F, hr.hand_landmarks or [], bs, t)
        if t0 is None: t0 = t
        for k, v in f.items(): acc.setdefault(k, []).append(v)
        if t - t0 >= 1.0: flush(t); acc, t0 = {}, t
    if t0 is not None and acc: flush(t0 + 1.0)
    cap.release(); pose.close(); hand.close(); face.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest"); ap.add_argument("out"); ap.add_argument("--fps", type=float, default=10)
    ap.add_argument("--models", default="models")
    a = ap.parse_args()
    paths = get_models(a.models)
    with open(a.manifest, newline="", encoding="utf-8") as f: rows = list(csv.DictReader(f))
    with open(a.out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["subject", "segment", "qtype", "label", "t0", "t1"] + KEYS); w.writeheader()
        for k, r in enumerate(rows):
            print(f"[{k + 1}/{len(rows)}] {r['subject']} {r.get('segment', '')} {r['video']}", file=sys.stderr)
            process_segment(r, paths, a.fps, w)


if __name__ == "__main__":
    main()
