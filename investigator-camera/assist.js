/* اقتراح أسئلة متابعة عند مواضع التلعثم
   1) تفريغ الإجابة بتوقيت الكلمات  2) مواضع التلعثم من الصوت والتفريغ  3) تقاطع مع مؤشر الحركة
   4) المحقق يصحّح الجملة المقتبسة  5) Claude يقترح 2–3 أسئلة  6) المحقق يقبل أو يتجاهل أو يعدّل */
(function (G) {
  'use strict';
  const $ = (i) => document.getElementById(i);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (s) => { s = Math.max(0, s || 0); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
  const norm = (s) => String(s || '').replace(/[\u064B-\u0652\u0640.,،؟?!…"'«»:؛\s]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const store = { get: (k, d) => { try { return localStorage.getItem('icam.' + k) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('icam.' + k, v); } catch (e) {} } };
  const TYPE_AR = { pause: 'وقفة', latency: 'تأخر بالرد', repeat: 'تكرار', filler: 'حشو', gap: 'فراغ بين الكلمات' };
  const VER_AR = { time: 'وقت', place: 'مكان', person: 'شخص', sequence: 'ترتيب أحداث', object: 'شيء', other: 'تفصيلة' };

  const SYSTEM = `أنت مساعد لمحقق في جلسة تحقيق رسمية. مهمتك اقتراح 2 إلى 3 أسئلة متابعة فقط، يقرر المحقق استخدامها أو تجاهلها.
السياق: النظام رصد موضع تلعثم (وقفة أطول من عادة الشخص، تأخر قبل الرد، تكرار كلمة، حشو) في إجابة الشخص. هذا لا يعني أنه يكذب؛ قد يكون متوتراً أو يتذكر.

قواعد إلزامية:
1. الأسئلة مفتوحة وغير إيحائية: لا تفترض الإجابة ولا تبدأ بـ "أليس" أو "هل صحيح أنك".
2. كل سؤال يطلب تفصيلة يمكن التحقق منها: وقت، مكان، شخص، ترتيب أحداث، شيء محدد. لا تسأل عن المشاعر أو النوايا.
3. لا تستخدم أي معلومة من "معلومات القضية" لم يذكرها الشخص نفسه في إجابته، لأن ذلك يلقّنه الإجابة. معلومات القضية للفهم فقط.
4. لا تلمّح أن إجابة الشخص مشكوك فيها أو متناقضة، ولا تذكر التلعثم أو التوتر في السؤال.
5. كل سؤال يستند إلى جملة قالها الشخص، وتنسخها حرفياً في حقل quote كما وردت في التفريغ.
6. إذا كانت الجملة المقتبسة غير مفهومة أو قصيرة جداً لبناء سؤال، أعد قائمة أسئلة فارغة واذكر السبب في note.
7. اكتب الأسئلة بالعربية الفصحى المبسطة، قصيرة وواضحة، سؤال واحد في كل جملة.
8. التفريغ آلي وقد يحتوي أخطاء؛ لا تبنِ سؤالاً على كلمة تبدو خطأ تفريغ.

أجب بكائن JSON واحد فقط بدون أي نص قبله أو بعده وبدون علامات markdown، بهذه الصيغة:
{"questions":[{"text":"نص السؤال","verifies":"time|place|person|sequence|object|other","quote":"الجملة التي استند إليها حرفياً","why":"سبب مختصر لاختيار هذا السؤال"}],"note":"ملاحظة اختيارية"}`;

  const A = { items: [], log: [] };
  let H = null, worker = null, wid = 0; const pending = {};

  A.init = function (hooks) {
    H = hooks;
    $('apiKey').value = store.get('key', '');
    $('aiModel').value = store.get('model', 'claude-haiku-5-5');
    $('asrModel').value = store.get('asr', 'onnx-community/whisper-base_timestamped');
    $('caseInfo').value = store.get('case', '');
    $('autoSend').checked = store.get('auto', '0') === '1';
    $('apiKey').onchange = () => store.set('key', $('apiKey').value.trim());
    $('aiModel').onchange = () => store.set('model', $('aiModel').value);
    $('asrModel').onchange = () => store.set('asr', $('asrModel').value);
    $('caseInfo').onchange = () => store.set('case', $('caseInfo').value);
    $('autoSend').onchange = () => store.set('auto', $('autoSend').checked ? '1' : '0');
    $('sgList').onclick = onClick;
    $('sgList').oninput = (e) => {
      const t = e.target, id = t.dataset.quote || t.dataset.full; if (!id) return;
      const it = A.items.find((x) => String(x.q.id) === id); if (!it) return;
      if (t.dataset.quote) it.quote = t.value; else it.text = t.value;
    };
    render();
  };
  A.reset = function () { A.items = []; A.log = []; render(); };

  function asr(groups) {
    if (!worker) {
      worker = new Worker('asr-worker.js', { type: 'module' });
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'progress') { setAsr(`تحميل نموذج التفريغ ${m.total ? Math.round(m.loaded / m.total * 100) + '%' : ''} · ${m.file || ''}`); return; }
        const p = pending[m.id]; if (!p) return;
        if (m.type === 'status') { setAsr(m.text); return; }
        delete pending[m.id];
        m.type === 'done' ? p.res(m) : p.rej(new Error(m.text));
      };
    }
    const id = ++wid;
    return new Promise((res, rej) => { pending[id] = { res, rej }; worker.postMessage({ id, model: $('asrModel').value, groups }); });
  }
  function setAsr(t) { const el = $('asrStatus'); if (el) el.textContent = t; }

  // مقاطع الكلام فقط، مدموجة إن كان الفراغ أقل من 0.6ث، وبحد أقصى 25ث للمقطع
  function speechGroups(S, q) {
    const fr = S.audioIn(q.start, q.end); if (!fr.length) return [];
    const segs = CamEngine.segments(fr, S.noiseFloor(q.end), 0.6);
    const groups = [];
    segs.forEach((s) => {
      for (let a = s.t0; a < s.t1; a += 25) {
        const t0 = Math.max(q.start, a - 0.2), t1 = Math.min(q.end, Math.min(s.t1, a + 25) + 0.2);
        const pcm = H.getPCM(t0, t1); if (pcm && pcm.length) groups.push({ offset: t0, pcm });
      }
    });
    return groups;
  }

  // يُستدعى عند انتهاء كل سؤال غير محايد
  A.onQuestionEnd = async function (S, q) {
    if (!q || q.phase === 'neutral') return;
    const it = { q, status: '', words: null, text: '', quote: '', results: null, busy: false, error: '' };
    const useAsr = $('asrModel').value !== 'off' && S.hasAudio && H.getPCM;
    if (q.triggers && q.triggers.length) { A.items.unshift(it); render(); }
    if (useAsr) {
      it.status = 'جارٍ التفريغ…'; render();
      try {
        const groups = speechGroups(S, q);
        if (groups.length) {
          const r = await asr(groups);
          it.words = r.words; it.text = r.text;
          S.transcriptTriggers(q, r.words);
          q.transcript = r.text;
        }
        it.status = it.text ? 'تم التفريغ' : 'لا يوجد كلام واضح';
      } catch (e) { it.status = 'تعذّر التفريغ: ' + e.message; }
      setAsr('');
    } else it.status = $('asrModel').value === 'off' ? 'التفريغ متوقف من الإعدادات، اكتب الجملة يدوياً' : 'لا يوجد صوت لهذا السؤال، اكتب الجملة يدوياً';
    if (!q.triggers || !q.triggers.length) { A.items = A.items.filter((x) => x !== it); render(); return; }
    if (!A.items.includes(it)) A.items.unshift(it);
    it.quote = quoteFor(it, q.triggers[0]);
    render();
    if ($('autoSend').checked && $('apiKey').value.trim() && it.quote) suggest(it);
  };

  function quoteFor(it, tr) {
    if (!it.words || !it.words.length) return '';
    const a = tr.at_s - 6, b = tr.at_s + tr.duration_s + 6;
    return it.words.filter((w) => w.t1 >= a && w.t0 <= b).map((w) => w.w).join(' ');
  }

  async function suggest(it) {
    const key = $('apiKey').value.trim();
    if (!key) { it.error = 'أدخل مفتاح Anthropic API في الإعدادات أولاً'; render(); return; }
    it.quote = (document.querySelector(`[data-quote="${it.q.id}"]`) || {}).value ?? it.quote;
    const full = (document.querySelector(`[data-full="${it.q.id}"]`) || {}).value ?? it.text;
    if (!it.quote.trim()) { it.error = 'اكتب الجملة المقتبسة أو صحّحها أولاً'; render(); return; }
    it.busy = true; it.error = ''; render();
    const tr = it.q.triggers;
    const payload = {
      investigator_question: it.q.text,
      answer_transcript: full || it.quote,
      quote: it.quote,
      triggers: tr.map((x) => ({ type: x.type, at_s: +x.at_s.toFixed(1), duration_s: +x.duration_s.toFixed(1), strength: x.cross && x.cross.crossed ? 'cross' : 'single' })),
      case_info: $('caseInfo').value.trim() || null,
    };
    const t0 = performance.now();
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: $('aiModel').value, max_tokens: 1200,
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: 'بيانات الموضع:\n' + JSON.stringify(payload, null, 1) }] }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
      const txt = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
      const m = txt.match(/\{[\s\S]*\}/); if (!m) throw new Error('الرد ليس JSON');
      const out = JSON.parse(m[0]);
      const src = norm(payload.answer_transcript);
      it.results = (out.questions || []).slice(0, 3).map((x) => ({ ...x, linked: !!x.quote && src.includes(norm(x.quote)), decision: null }));
      it.note = out.note || '';
      it.ms = Math.round(performance.now() - t0);
      const rec = { qid: it.q.id, question: it.q.text, triggers: payload.triggers, quote: it.quote, model: $('aiModel').value, ms: it.ms, questions: it.results };
      A.log.push(rec); it.rec = rec; H.onLog && H.onLog(A.log);
    } catch (e) { it.error = 'خطأ من Claude: ' + e.message; }
    it.busy = false; render();
  }

  function onClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const it = A.items.find((x) => String(x.q.id) === b.dataset.q); if (!it) return;
    if (b.dataset.act === 'seek') H.seek(+b.dataset.t);
    if (b.dataset.act === 'suggest') suggest(it);
    if (b.dataset.act === 'decide') {
      const r = it.results[+b.dataset.i];
      if (b.dataset.d === 'edited') {
        const ta = document.querySelector(`[data-edit="${it.q.id}-${b.dataset.i}"]`);
        if (!ta) { r.editing = true; render(); return; }
        r.edited_text = ta.value.trim(); r.editing = false;
      }
      r.decision = b.dataset.d; r.decided_at = new Date().toISOString();
      H.onLog && H.onLog(A.log); render();
    }
  }

  function render() {
    const el = $('sgList'); if (!el) return;
    if (!A.items.length) { el.innerHTML = '<p class="tag">ستظهر هنا مواضع التلعثم بعد انتهاء كل سؤال، مع أسئلة متابعة مقترحة.</p>'; return; }
    el.innerHTML = A.items.map((it) => {
      const q = it.q, tr = q.triggers || [];
      const crossed = tr.some((x) => x.cross && x.cross.crossed);
      const chips = tr.map((x) => `<button class="tchip" data-act="seek" data-q="${q.id}" data-t="${x.at_s}" title="انتقل للحظة">▶ ${fmt(x.at_s)} · ${esc(x.why)}${x.cross && x.cross.feats.length ? ' + ' + esc(x.cross.feats.slice(0, 2).join('، ')) : ''}</button>`).join('');
      const res = it.results ? it.results.map((r, i) => `<li class="${r.decision || ''}">
          <b>${esc(r.edited_text || r.text)}</b>
          <div class="tag">يتحقق من: ${esc(VER_AR[r.verifies] || r.verifies || '—')} · ${esc(r.why || '')}</div>
          <div class="tag">مستند إلى: «${esc(r.quote || '')}» ${r.linked ? '' : '<span class="warn">⚠ لم أجد هذه الجملة في التفريغ</span>'}</div>
          ${r.editing ? `<textarea data-edit="${q.id}-${i}">${esc(r.text)}</textarea>` : ''}
          <div class="acts">${r.decision ? `<span class="tag">${{ accepted: 'قُبل', ignored: 'تُجوهل', edited: 'عُدّل وقُبل' }[r.decision]}</span>` : `
            <button data-act="decide" data-d="accepted" data-q="${q.id}" data-i="${i}">قبول</button>
            <button data-act="decide" data-d="edited" data-q="${q.id}" data-i="${i}">${r.editing ? 'حفظ التعديل' : 'تعديل'}</button>
            <button data-act="decide" data-d="ignored" data-q="${q.id}" data-i="${i}">تجاهل</button>`}</div></li>`).join('') : '';
      return `<article class="sg">
        <div class="sgh"><b>${esc(CamEngine.QTYPES[q.phase])} · ${esc(q.text)}</b><span class="lv ${crossed ? 'h' : 'm'}">${crossed ? 'إشارات متقاطعة' : 'إشارة واحدة'}</span></div>
        <div class="chips">${chips}</div>
        <div class="tag">${esc(it.status)}</div>
        <label class="ql">الجملة المقتبسة من إجابته (صحّح التفريغ قبل الإرسال)<textarea data-quote="${q.id}" rows="2">${esc(it.quote)}</textarea></label>
        ${it.text ? `<details><summary>التفريغ الكامل للإجابة</summary><textarea data-full="${q.id}" rows="3">${esc(it.text)}</textarea></details>` : ''}
        <div class="acts"><button class="pri" data-act="suggest" data-q="${q.id}" ${it.busy ? 'disabled' : ''}>${it.busy ? 'جارٍ الاقتراح…' : it.results ? 'اقترح من جديد' : 'اقترح أسئلة'}</button>${it.ms ? `<span class="tag">${(it.ms / 1000).toFixed(1)} ث</span>` : ''}</div>
        ${it.error ? `<p class="warn">${esc(it.error)}</p>` : ''}
        ${it.note ? `<p class="tag">${esc(it.note)}</p>` : ''}
        ${res ? `<ol class="sgq">${res}</ol>` : ''}
      </article>`;
    }).join('');
  }
  A.render = render;
  A.stats = function () {
    const all = [].concat(...A.log.map((r) => r.questions));
    const dec = all.filter((x) => x.decision);
    return { total: all.length, accepted: dec.filter((x) => x.decision !== 'ignored').length, decided: dec.length, linked: all.filter((x) => x.linked).length };
  };

  G.CamAssist = A;
})(window);
