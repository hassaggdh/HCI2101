"""تعريف الميزات المشترك بين الموقع (engine.js) وسكربتات التدريب.
يجب أن يبقى الترتيب والأسماء مطابقة لـ FEATS في engine.js، لأن النموذج المصدَّر يقرأ الميزات بهذا الترتيب."""

FEATURES = [
    # (key, group, min_sd)
    ("blink", "face", 3), ("brow", "face", 0.004), ("lips", "face", 0.006),
    ("bs_browUp", "face", 0.03), ("bs_browDown", "face", 0.03), ("bs_eyeWide", "face", 0.03),
    ("bs_eyeSquint", "face", 0.03), ("bs_mouthPress", "face", 0.03), ("bs_lipRoll", "face", 0.03),
    ("bs_frown", "face", 0.03), ("bs_smile", "face", 0.03), ("bs_jaw", "face", 0.03),
    ("head", "head", 0.02), ("yaw", "head", 0.02), ("pitch", "head", 0.02),
    ("hands", "body", 0.04), ("touch", "body", 0.08), ("torso", "body", 0.015), ("lean", "body", 0.01),
    ("f0", "voice", 6), ("loud", "voice", 1.5), ("talk", "voice", 0.12), ("rate", "voice", 0.4),
]
KEYS = [k for k, _, _ in FEATURES]
MIN_SD = {k: m for k, _, m in FEATURES}
QTYPES = ["neutral", "provocative", "investigation"]
