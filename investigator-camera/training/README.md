# تدريب النموذج — كاميرا دعم التحقيق

النموذج يتعلم التفريق بين **الراحة والتوتر مقارنةً بخط الأساس الشخصي**. هذا ليس كشفاً للصدق أو الكذب. نوع السؤال (محايد، استفزازي، تحقيق) يعرفه النظام من سجل الجلسة، ويدخل للنموذج كمُدخل، ولا يحاول النموذج أن يخمّنه.

## الملفات

| الملف | وظيفته |
|---|---|
| `features.py` | قائمة الميزات الـ23 بنفس ترتيب `engine.js`. أي تعديل يكون في الملفين معاً |
| `extract_video.py` | يستخرج الميزات من الفيديوهات (حركة، 52 تعبير وجه، صوت) بنوافذ مدتها ثانية |
| `sessions_to_csv.py` | يحوّل ملفات JSON المصدّرة من الموقع إلى نفس الصيغة |
| `train.py` | يطبّع الميزات لكل شخص، ويقيّم بـ leave-one-subject-out، ويقارن بين وجود نوع السؤال وغيابه، ثم يصدّر `model.onnx` |
| `train_gru.py` | الإصدار الثاني: GRU على تسلسل النوافذ مع embedding لنوع السؤال |

## التثبيت

```
pip install mediapipe numpy pandas scikit-learn skl2onnx onnxruntime opencv-python
# اختياري: pip install xgboost torch onnx
```
يحتاج `ffmpeg` لاستخراج الصوت.

## المراحل

**1. StressID أو UBFC-Phys: التدريب**
اكتب `manifest.csv` يربط كل مقطع بالشخص ونوع المهمة والتسمية:
```
video,subject,segment,qtype,label,start,end
S01/breathing.mp4,S01,breath,neutral,0,,
S01/stroop.mp4,S01,stroop,investigation,1,,
S01/reading.mp4,S01,read,neutral,0,,
```
- المهام الهادئة (التنفس، القراءة) نوعها `neutral`، ومنها يُحسب خط الأساس.
- التسمية `label` تؤخذ من تقييم التوتر الموجود في بيانات المجموعة، مثلاً 1 إذا تجاوز التقييم الذاتي حداً تحدده أنت.
```
python extract_video.py manifest.csv stressid.csv --fps 10
python train.py stressid.csv --out ..
```
بعد التشغيل ينتج `model.onnx` و`model_meta.json` بجانب `index.html`، ويظهر «النموذج المدرّب» في الموقع تلقائياً.

**بوابة 1:** لا تنتقل للمرحلة 2 قبل أن تكون AUC بطريقة leave-one-subject-out فوق 0.5 بفارق واضح.

**2. تسجيلات الفريق (3 إلى 5 أشخاص): معايرة فقط**
سجّل جلسات من الموقع، وصدّر JSON من زر «تنزيل JSON»، ثم:
```
python sessions_to_csv.py session-*.json -o team.csv --label-map neutral=0,provocative=1
```
الهدف هنا مراجعة يدوية: هل الميزات منطقية على كاميرتكم وفي إضاءتكم؟ لا تقِس الدقة على هذه التسجيلات.

**بوابة 2:** كل ميزة لها قيم في أغلب النوافذ، ولا توجد ميزة ثابتة على صفر.

**3. DOLOS أو Bag-of-Lies: قياس فقط**
```
python extract_video.py dolos_manifest.csv dolos.csv
python train.py stressid.csv --test dolos.csv --no-export
```
النتيجة تعطيك الحد الواقعي لأداء النموذج على بيانات ما رآها. لا تدرّب النموذج على هذه البيانات.

**بوابة 3:** إذا كانت النتيجة عبر المجموعة الأخرى قريبة من 0.5، فالنموذج لا يعمم على بيانات جديدة، ويبقى في الموقع كمؤشر تجريبي فقط.

**4. GRU (اختياري)**
```
python train_gru.py stressid.csv --epochs 30
```
اعتمده فقط إذا كانت AUC أعلى من `train.py`.

## ملاحظات

- اختُبر `train.py` و`sessions_to_csv.py` وجزء الصوت في `extract_video.py`. أما الجزء البصري في `extract_video.py` و`train_gru.py` فلم يُشغَّلا هنا، لأن نماذج MediaPipe وحزمة torch لم تكن متاحة.
- عند أول تشغيل، `extract_video.py` ينزّل نماذج MediaPipe من storage.googleapis.com.
