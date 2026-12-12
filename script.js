import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBHGxP7CzjpXh2cHrFin0EKSG42KVR4qpw",
  authDomain: "my-notes-app-b21a8.firebaseapp.com",
  projectId: "my-notes-app-b21a8",
  storageBucket: "my-notes-app-b21a8.firebasestorage.app",
  messagingSenderId: "783787952283",
  appId: "1:783787952283:web:9542387d58ce488bd25e3e",
  measurementId: "G-93R76E1954"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);

let currentUser = null;
"use strict";
const STORE_KEY = "pro_arabic_notes_v1";
function storeKey() {
  return STORE_KEY + "_" + (currentUser ? currentUser.uid : "guest");
}
function setSaveState(text) {
  const el = document.getElementById("saveState");
  if (el) el.textContent = text;
}
function stampOf(st) {
  if (!st || !Array.isArray(st.subjects) || !st.subjects.length) return 0;
  return st.savedAt || Math.max(...st.subjects.map((x) => x.updated || 0));
}
const colors = [
  "#d8b36b",
  "#8aa7ff",
  "#72d391",
  "#ef6262",
  "#c084fc",
  "#38bdf8",
];
const templates = {
  summary:
    "<h2>ملخص الدرس</h2><ul><li><b>الفكرة الأساسية:</b> </li><li><b>القوانين أو التعاريف:</b> </li><li><b>مثال مهم:</b> </li></ul>",
  tasks:
    "<h2>الواجبات والمهام</h2><ul><li>المهمة الأولى: </li><li>الموعد النهائي: </li><li>ملاحظات إضافية: </li></ul>",
  questions:
    "<h2>أسئلة للمراجعة</h2><ol><li>ما أهم نقطة في الدرس؟</li><li>ما الجزء الذي يحتاج مراجعة؟</li><li>كيف أطبق الفكرة على مثال؟</li></ol>",
};
const $ = (selector) => document.querySelector(selector);
const appUI = $(".app");
const subjectsEl = $("#subjects");
const editor = $("#editor");
const titleInput = $("#noteTitle");
const visualTitle = $("#visualTitle");
const toast = $("#toast");
let state = loadState();
let activeId = state.activeId || (state.subjects[0] && state.subjects[0].id);
let saveTimer = null;
let mediaRecorder = null;
let audioChunks = [];
let recordStartedAt = 0;
let recordTimer = null;
function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, "0");
  const seconds = String(total % 60).padStart(2, "0");
  return minutes + ":" + seconds;
}
function setRecordingUi(isRecording) {
  const btn = $("#recordBtn");
  btn.classList.toggle("recording", isRecording);
  $("#recordLabel").textContent = isRecording ? "إيقاف التسجيل" : "بدء التسجيل";
  if (!isRecording) $("#recordStatus").textContent = "جاهز";
}
function insertAudioIntoEditor(dataUrl) {
  const stamp = new Intl.DateTimeFormat("ar-SA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());
  const html =
    '<div class=\"audio-note\" contenteditable=\"false\"><b>تسجيل صوتي - ' +
    stamp +
    '</b><div class=\"audio-desc\" contenteditable=\"true\" data-ph=\"اكتب وصفاً للتسجيل…\"></div><audio controls src=\"' +
    dataUrl +
    '\"></audio></div><p><br></p>';
  editor.focus();
  document.execCommand("insertHTML", false, html);
  updateStats();
  scheduleSave();
  const descs = editor.querySelectorAll(".audio-desc");
  if (descs.length) descs[descs.length - 1].focus();
}
function ensureAudioDesc() {
  editor.querySelectorAll(".audio-note").forEach((note) => {
    const audio = note.querySelector("audio");
    if (!audio || note.querySelector(".audio-desc")) return;
    const d = document.createElement("div");
    d.className = "audio-desc";
    d.contentEditable = "true";
    d.dataset.ph = "اكتب وصفاً للتسجيل…";
    audio.before(d);
  });
}
editor.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.classList && event.target.classList.contains("audio-desc"))
    event.preventDefault();
});
async function startRecording() {
  if (
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia ||
    !window.MediaRecorder
  ) {
    alert(
      "المتصفح لا يدعم تسجيل الصوت. جرب Chrome أو Edge عبر localhost أو HTTPS.",
    );
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream);
    mediaRecorder.addEventListener("dataavailable", (event) => {
      if (event.data && event.data.size) audioChunks.push(event.data);
    });
    mediaRecorder.addEventListener("stop", () => {
      clearInterval(recordTimer);
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(audioChunks, {
        type: mediaRecorder.mimeType || "audio/webm",
      });
      const reader = new FileReader();
      reader.addEventListener("loadend", () => {
        insertAudioIntoEditor(reader.result);
        $("#recordStatus").textContent = "تمت الإضافة";
        window.setTimeout(
          () => ($("#recordStatus").textContent = "جاهز"),
          1400,
        );
      });
      reader.readAsDataURL(blob);
      setRecordingUi(false);
    });
    mediaRecorder.start();
    recordStartedAt = Date.now();
    setRecordingUi(true);
    $("#recordStatus").textContent = "00:00";
    recordTimer = window.setInterval(() => {
      $("#recordStatus").textContent = formatDuration(
        Date.now() - recordStartedAt,
      );
    }, 500);
  } catch (error) {
    alert("تعذر تشغيل الميكروفون. تأكد من منح الإذن للمتصفح.");
    setRecordingUi(false);
  }
}
function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === "recording")
    mediaRecorder.stop();
}

function defaultState() {
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  return {
    activeId: id,
    subjects: [
      {
        id,
        title: "مادة جديدة",
        color: "#d8b36b",
        body: "<p>هذا تطبيق مذكرات عادي بتصميم احترافي. أضف موادك من القائمة الجانبية واكتب ملاحظاتك هنا.</p><ul><li>اكتب ملاحظاتك مع تنسيق كامل</li><li>احفظ تلقائياً</li><li>صدّر المذكرة عند الحاجة</li></ul>",
        updated: Date.now(),
      },
    ],
  };
}
function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey()));
    return saved && Array.isArray(saved.subjects) && saved.subjects.length
      ? saved
      : defaultState();
  } catch (error) {
    return defaultState();
  }
}
function persist() {
  state.savedAt = Date.now();
  try {
    localStorage.setItem(storeKey(), JSON.stringify(state));
  } catch (error) {
    setSaveState("تعذر الحفظ المحلي (المساحة ممتلئة)");
    return;
  }
  setSaveState(currentUser ? "جارٍ المزامنة…" : "تم الحفظ محلياً");
  scheduleCloudSave();
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 1200);
}
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    syncActive();
    persist();
    renderSubjects();
  }, 350);
}
function activeSubject() {
  return (
    state.subjects.find((item) => item.id === activeId) || state.subjects[0]
  );
}
function escapeText(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
function subjectButton(subject) {
  const item = document.createElement("div");
  item.className = "subject" + (subject.id === activeId ? " active" : "");
  item.draggable = true;
  item.tabIndex = 0;
  item.setAttribute("role", "button");
  item.innerHTML =
    '<i class="badge" style="background:' +
    subject.color +
    '"></i><div><div class="subject-top"><b>' +
    escapeText(subject.title) +
    '</b><button type="button" class="subject-del" title="حذف المادة" aria-label="حذف المادة">×</button></div><span>' +
    formatDate(subject.updated) +
    "</span></div>";
  item.querySelector(".subject-del").addEventListener("click", (event) => {
    event.stopPropagation();
    deleteSubject(subject.id);
  });
  item.addEventListener("keydown", (event) => {
    if (event.target === item && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      item.click();
    }
  });
  item.addEventListener("click", () => {
    syncActive();
    activeId = subject.id;
    state.activeId = activeId;
    renderAll();
    persist();
  });
  item.addEventListener("dragstart", (event) => {
    event.dataTransfer.setData("text/plain", subject.id);
    event.dataTransfer.effectAllowed = "move";
    item.classList.add("dragging");
  });
  item.addEventListener("dragend", () => item.classList.remove("dragging"));
  return item;
}
function deleteSubject(id) {
  const target = state.subjects.find((s) => s.id === id);
  if (!target) return;
  if (!confirm("حذف المادة «" + target.title + "»؟")) return;
  if (state.subjects.length <= 1) {
    target.title = "مادة جديدة";
    target.body = "<p></p>";
    delete target.folderId;
    activeId = target.id;
  } else {
    syncActive();
    state.subjects = state.subjects.filter((s) => s.id !== id);
    if (activeId === id) activeId = state.subjects[0].id;
  }
  state.activeId = activeId;
  renderAll();
  persist();
}
function moveSubject(subjectId, folderId) {
  const subject = state.subjects.find((s) => s.id === subjectId);
  if (!subject || (subject.folderId || null) === (folderId || null)) return;
  syncActive();
  if (folderId) subject.folderId = folderId;
  else delete subject.folderId;
  persist();
  renderSubjects();
}
function makeDropTarget(el, folderId) {
  el.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    el.classList.add("drag-over");
  });
  el.addEventListener("dragleave", (event) => {
    if (!el.contains(event.relatedTarget)) el.classList.remove("drag-over");
  });
  el.addEventListener("drop", (event) => {
    event.preventDefault();
    event.stopPropagation();
    el.classList.remove("drag-over");
    moveSubject(event.dataTransfer.getData("text/plain"), folderId);
  });
}
function folderButton(text, title, handler) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "folder-act";
  btn.textContent = text;
  btn.title = title;
  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    handler();
  });
  return btn;
}
function renderSubjects() {
  if (!Array.isArray(state.folders)) state.folders = [];
  const query = $("#search").value.trim().toLowerCase();
  const matches = (s) => s.title.toLowerCase().includes(query);
  subjectsEl.innerHTML = "";
  state.folders.forEach((folder) => {
    const inside = state.subjects.filter((s) => s.folderId === folder.id);
    const shown = inside.filter(matches);
    if (query && !shown.length && !folder.title.toLowerCase().includes(query))
      return;
    if (!folder.color)
      folder.color = colors[Math.floor(Math.random() * colors.length)];
    const open = query ? true : folder.open !== false;
    const box = document.createElement("div");
    box.className = "folder" + (open ? " open" : "");
    const head = document.createElement("div");
    head.className = "folder-head";
    const name = document.createElement("span");
    name.className = "folder-name";
    name.textContent = folder.title;
    const dot = document.createElement("i");
    dot.className = "folder-dot";
    dot.style.background = folder.color;
    const arrow = document.createElement("span");
    arrow.className = "folder-arrow";
    arrow.textContent = open ? "▾" : "◂";
    box.style.borderColor = folder.color + "88";
    box.style.setProperty("--fc", folder.color);
    const count = document.createElement("span");
    count.className = "folder-count";
    count.textContent = inside.length;
    head.append(
      dot,
      name,
      count,
      arrow,
      folderButton("✎", "إعادة تسمية المجلد", () => {
        const t = prompt("اسم المجلد", folder.title);
        if (t && t.trim()) {
          folder.title = t.trim();
          persist();
          renderSubjects();
        }
      }),
      folderButton("×", "حذف المجلد (المواد تبقى)", () => {
        if (!confirm("حذف المجلد؟ المواد داخله ستبقى ولن تُحذف.")) return;
        state.subjects.forEach((s) => {
          if (s.folderId === folder.id) delete s.folderId;
        });
        state.folders = state.folders.filter((f) => f.id !== folder.id);
        persist();
        renderSubjects();
      }),
    );
    head.addEventListener("click", () => {
      folder.open = !open;
      persist();
      renderSubjects();
    });
    box.appendChild(head);
    if (open) {
      const body = document.createElement("div");
      body.className = "folder-body";
      if (shown.length) shown.forEach((s) => body.appendChild(subjectButton(s)));
      else if (!query) {
        const hint = document.createElement("p");
        hint.className = "folder-empty";
        hint.textContent = "اسحب مادة وأفلتها هنا";
        body.appendChild(hint);
      }
      box.appendChild(body);
    }
    makeDropTarget(box, folder.id);
    subjectsEl.appendChild(box);
  });
  const loose = document.createElement("div");
  loose.className = "loose";
  state.subjects
    .filter((s) => !state.folders.some((f) => f.id === s.folderId))
    .filter(matches)
    .forEach((s) => loose.appendChild(subjectButton(s)));
  makeDropTarget(loose, null);
  subjectsEl.appendChild(loose);
}
function renderEditor() {
  const subject = activeSubject();
  if (!subject) return;
  titleInput.value = subject.title;
  visualTitle.textContent = subject.title;
  visualTitle.style.color = subject.color;
  editor.innerHTML = subject.body || "";
  ensureAudioDesc();
  if (typeof selectFigure === "function") selectFigure(null);
  updateStats();
}
function renderPalette() {
  const palette = $("#palette");
  palette.innerHTML = "";
  colors.forEach((color) => {
    const btn = document.createElement("button");
    btn.className = "color";
    btn.style.background = color;
    btn.title = color;
    btn.addEventListener("click", () => {
      const s = activeSubject();
      s.color = color;
      s.updated = Date.now();
      visualTitle.style.color = color;
      persist();
      renderSubjects();
    });
    palette.appendChild(btn);
  });
}
function renderAll() {
  renderSubjects();
  renderEditor();
  renderPalette();
}
function syncActive() {
  const subject = activeSubject();
  if (!subject) return;
  subject.title = titleInput.value.trim() || "بدون عنوان";
  subject.body = editor.innerHTML;
  subject.updated = Date.now();
  state.activeId = activeId;
}
function formatDate(time) {
  return new Intl.DateTimeFormat("ar-SA", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(time));
}
function applyAutoDir() {
  editor
    .querySelectorAll("p,li,h1,h2,blockquote")
    .forEach((el) => {
      if (el.getAttribute("dir") !== "auto") el.setAttribute("dir", "auto");
    });
}
function upgradeImages() {
  editor.querySelectorAll("img").forEach((img) => {
    if (img.closest("figure.image-note") || img.closest(".audio-note")) return;
    const fig = document.createElement("figure");
    fig.className = "image-note";
    fig.contentEditable = "false";
    if (img.style.width && img.style.width.endsWith("px"))
      fig.style.width = img.style.width;
    img.removeAttribute("style");
    img.removeAttribute("width");
    img.removeAttribute("height");
    img.replaceWith(fig);
    fig.appendChild(img);
  });
}
function updateStats() {
  upgradeImages();
  applyAutoDir();
  const text = editor.innerText.trim();

}
function command(name, value = null) {
  editor.focus();
  document.execCommand(name, false, value);
  scheduleSave();
  updateToolState();
}
function updateToolState() {
  document.querySelectorAll("[data-cmd]").forEach((btn) => {
    let on = false;
    try {
      on = document.queryCommandState(btn.dataset.cmd);
    } catch (error) {}
    btn.classList.toggle("active", on);
  });
  const block = (document.queryCommandValue("formatBlock") || "")
    .toLowerCase()
    .replace(/[<>]/g, "");
  $("#format").value = ["h1", "h2", "blockquote"].includes(block) ? block : "p";
}
document.addEventListener("selectionchange", () => {
  if (isSelectionInsideEditor()) updateToolState();
});

function placeCaretAtEnd(element) {
  element.focus();
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
function isSelectionInsideEditor() {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount) return false;
  const node = selection.anchorNode;
  return node === editor || editor.contains(node);
}
function insertHtmlInsideEditor(html) {
  editor.focus();
  if (!isSelectionInsideEditor()) placeCaretAtEnd(editor);
  document.execCommand("insertHTML", false, html);
  updateStats();
  scheduleSave();
}
function escapeAttribute(text) {
  return String(text).replace(
    /[&<>\"]/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;" })[char],
  );
}
function imageHtml(src, caption) {
  const safeCaption = caption ? escapeText(caption) : "صورة مضافة داخل المذكرة";
  const safeSrc = escapeAttribute(src);
  return (
    '<figure class=\"image-note\" contenteditable=\"false\"><img src=\"' +
    safeSrc +
    '\" alt=\"' +
    safeCaption +
    '\" loading=\"lazy\"></figure><p><br></p>'
  );
}
function insertImageFile(file) {
  if (!file || !file.type || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    insertHtmlInsideEditor(
      imageHtml(reader.result, file.name || "صورة من الحافظة"),
    );
    const added = Array.from(editor.querySelectorAll("figure.image-note")).find(
      (f) => f.querySelector("img").getAttribute("src") === reader.result,
    );
    if (added) selectFigure(added);
  });
  reader.readAsDataURL(file);
}
function handleEditorPaste(event) {
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const imageFiles = Array.from(clipboard.files || []).filter((file) =>
    file.type.startsWith("image/"),
  );
  if (imageFiles.length) {
    event.preventDefault();
    imageFiles.forEach(insertImageFile);
    return;
  }
  const html = clipboard.getData("text/html");
  if (html && /<img[\s\S]*?>/i.test(html)) {
    event.preventDefault();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const images = Array.from(doc.images)
      .map((img) => img.currentSrc || img.src)
      .filter(Boolean);
    if (images.length) {
      images.forEach((src, index) =>
        insertHtmlInsideEditor(imageHtml(src, "صورة ملصقة " + (index + 1))),
      );
    } else {
      const text = clipboard.getData("text/plain");
      if (text) document.execCommand("insertText", false, text);
    }
  }
}
function handleEditorDrop(event) {
  const files = Array.from(
    event.dataTransfer && event.dataTransfer.files
      ? event.dataTransfer.files
      : [],
  ).filter((file) => file.type.startsWith("image/"));
  if (!files.length) return;
  event.preventDefault();
  files.forEach(insertImageFile);
}

function togglePanel(panel) {
  const isMobile = window.matchMedia("(max-width:760px)").matches;
  if (panel === "subjects") {
    appUI.classList.toggle(isMobile ? "show-subjects-mobile" : "hide-subjects");
  } else {
    appUI.classList.toggle(isMobile ? "show-inspector-mobile" : "hide-inspector");
  }
}
$("#toggleSubjects").addEventListener("click", () => togglePanel("subjects"));
$("#toggleInspector").addEventListener("click", () => togglePanel("inspector"));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    appUI.classList.remove("show-subjects-mobile", "show-inspector-mobile");
  }
});

$("#addSubject").addEventListener("click", () => {
  syncActive();
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  state.subjects.unshift({
    id,
    title: "مادة جديدة",
    color: colors[state.subjects.length % colors.length],
    body: "<p></p>",
    updated: Date.now(),
  });
  activeId = id;
  state.activeId = id;
  renderAll();
  persist();
  titleInput.focus();
  titleInput.select();
});
$("#addFolder").addEventListener("click", () => {
  const title = prompt("اسم المجلد الجديد");
  if (!title || !title.trim()) return;
  if (!Array.isArray(state.folders)) state.folders = [];
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  state.folders.push({
    id,
    title: title.trim(),
    open: true,
    color: colors[Math.floor(Math.random() * colors.length)],
  });
  persist();
  renderSubjects();
});
$("#saveBtn").addEventListener("click", () => {
  syncActive();
  persist();
  renderSubjects();
});
$("#printBtn").addEventListener("click", () => {
  syncActive();
  persist();
  window.print();
});
window.addEventListener("beforeprint", () => {
  syncActive();
  visualTitle.textContent = titleInput.value || "بدون عنوان";
});
$("#search").addEventListener("input", renderSubjects);
titleInput.addEventListener("input", () => {
  visualTitle.textContent = titleInput.value || "بدون عنوان";
  scheduleSave();
});
editor.addEventListener("input", () => {
  updateStats();
  scheduleSave();
});

document
  .querySelectorAll("[data-cmd]")
  .forEach((btn) =>
    btn.addEventListener("click", () => command(btn.dataset.cmd)),
  );
$("#format").addEventListener("change", (event) =>
  command("formatBlock", event.target.value),
);
$("#fontSize").addEventListener("change", (event) => {
  if (event.target.value) command("fontSize", event.target.value);
  event.target.value = "";
});
document.querySelectorAll("[data-template]").forEach((btn) =>
  btn.addEventListener("click", () => {
    editor.focus();
    document.execCommand("insertHTML", false, templates[btn.dataset.template]);
    scheduleSave();
    updateStats();
  }),
);
$("#recordBtn").addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state === "recording") stopRecording();
  else startRecording();
});

/* ===== التحكم بالصور: تحديد، تغيير الحجم، المحاذاة، النقل ===== */
const paperEl = document.querySelector(".paper");
const overlay = document.createElement("div");
overlay.className = "img-overlay";
overlay.hidden = true;
overlay.innerHTML =
  '<div class="img-tools">' +
  '<button type="button" data-a="right" title="الصورة يمين والنص على يسارها">⇥</button>' +
  '<button type="button" data-a="center" title="وسط (بدون نص بجانبها)">↔</button>' +
  '<button type="button" data-a="left" title="الصورة يسار والنص على يمينها">⇤</button>' +
  '<span class="sep"></span>' +
  '<button type="button" data-up="-1" title="نقل للأعلى">↑</button>' +
  '<button type="button" data-up="1" title="نقل للأسفل">↓</button>' +
  '<span class="sep"></span>' +
  '<button type="button" data-z="0.8" title="تصغير">−</button>' +
  '<button type="button" data-z="1.25" title="تكبير">+</button>' +
  '<button type="button" data-w="100" title="عرض كامل">▭</button>' +
  '<span class="sep"></span>' +
  '<button type="button" data-del="1" title="حذف الصورة" class="del">×</button></div>' +
  '<i class="rz" data-h="nw"></i><i class="rz" data-h="ne"></i><i class="rz" data-h="sw"></i><i class="rz" data-h="se"></i>';
paperEl.appendChild(overlay);
const dropLine = document.createElement("div");
dropLine.className = "drop-line";
dropLine.hidden = true;
paperEl.appendChild(dropLine);
let selFig = null;
let figKeys = false;

function placeOverlay() {
  if (!selFig || !editor.contains(selFig)) {
    overlay.hidden = true;
    return;
  }
  const p = paperEl.getBoundingClientRect();
  const r = selFig.getBoundingClientRect();
  overlay.hidden = false;
  overlay.style.left = r.left - p.left + "px";
  overlay.style.top = r.top - p.top + "px";
  overlay.style.width = r.width + "px";
  overlay.style.height = r.height + "px";
  const tools = overlay.querySelector(".img-tools");
  tools.style.left = "50%";
  const tr = tools.getBoundingClientRect();
  let dx = 0;
  if (tr.right > p.right - 4) dx = p.right - 4 - tr.right;
  if (tr.left + dx < p.left + 4) dx = p.left + 4 - tr.left;
  if (dx) tools.style.left = "calc(50% + " + dx + "px)";
}
function selectFigure(fig) {
  if (selFig) selFig.classList.remove("selected");
  selFig = fig;
  figKeys = !!fig;
  if (fig) fig.classList.add("selected");
  placeOverlay();
}
function setFree(fig, x, y) {
  const ew = editor.clientWidth;
  const eh = editor.offsetHeight;
  const w = Math.min(fig.offsetWidth, ew);
  const h = fig.offsetHeight;
  x = Math.max(0, Math.min(ew - w, x));
  y = Math.max(0, Math.min(Math.max(0, eh - h), y));
  fig.style.position = "absolute";
  fig.style.float = "none";
  fig.style.margin = "0";
  fig.style.right = "auto";
  fig.style.left = ((x / ew) * 100).toFixed(2) + "%";
  fig.style.top = Math.round(y) + "px";
  fig.style.width = ((w / ew) * 100).toFixed(2) + "%";
  fig.dataset.align = "free";
}
function setAlign(fig, a) {
  if (fig.dataset.align === "free") {
    ["position", "left", "top", "right"].forEach((k) => (fig.style[k] = ""));
    fig.style.margin = "";
  }
  const isFloat = a !== "center";
  const side = a.replace("float-", "");
  fig.style.float = isFloat ? side : "";
  if (isFloat) {
    fig.style.marginLeft = side === "right" ? "20px" : "0";
    fig.style.marginRight = side === "left" ? "20px" : "0";
    fig.style.marginTop = "6px";
    fig.style.marginBottom = "8px";
    if (fig.getBoundingClientRect().width > editor.clientWidth * 0.6)
      fig.style.width = "40%";
  } else {
    fig.style.marginLeft = "auto";
    fig.style.marginRight = "auto";
    fig.style.marginTop = "";
    fig.style.marginBottom = "";
  }
  fig.dataset.align = a;
}
function topBlock(el) {
  while (el.parentElement && el.parentElement !== editor) el = el.parentElement;
  return el;
}
function moveFigure(fig, dir) {
  const top = topBlock(fig);
  if (top !== fig) {
    if (dir < 0) editor.insertBefore(fig, top);
    else top.after(fig);
    return;
  }
  const sib = dir < 0 ? fig.previousElementSibling : fig.nextElementSibling;
  if (!sib) return;
  if (dir < 0) editor.insertBefore(fig, sib);
  else sib.after(fig);
}
function figChanged() {
  placeOverlay();
  scheduleSave();
}
let suppressClick = false;
let hoverOnly = false;
editor.addEventListener("click", (event) => {
  if (suppressClick) return;
  hoverOnly = false;
  overlay.classList.remove("hover-only");
  selectFigure(event.target.closest && event.target.closest("figure.image-note"));
});
/* عند تمرير الماوس على الصورة تظهر مقابض التكبير فوراً */
editor.addEventListener("pointerover", (event) => {
  if (event.buttons) return;
  const fig = event.target.closest && event.target.closest("figure.image-note");
  if (!fig || fig === selFig) return;
  if (selFig && !hoverOnly) return;
  hoverOnly = true;
  overlay.classList.add("hover-only");
  selectFigure(fig);
});
document.addEventListener("pointerover", (event) => {
  if (!hoverOnly || !selFig || event.buttons) return;
  if (selFig.contains(event.target) || overlay.contains(event.target)) return;
  hoverOnly = false;
  overlay.classList.remove("hover-only");
  selectFigure(null);
});
document.addEventListener("pointerdown", (event) => {
  if (!selFig) return;
  if (overlay.contains(event.target) || selFig.contains(event.target)) return;
  selectFigure(null);
});
document.addEventListener("keydown", (event) => {
  if (!selFig) return;
  if (figKeys && (event.key === "Delete" || event.key === "Backspace")) {
    event.preventDefault();
    selFig.remove();
    selectFigure(null);
    scheduleSave();
    return;
  }
  if (event.key === "Escape") selectFigure(null);
  else if (!event.ctrlKey && !event.metaKey) figKeys = false;
});
overlay.querySelector(".img-tools").addEventListener("click", (event) => {
  const btn = event.target.closest("button");
  if (!btn || !selFig) return;
  if (btn.dataset.a) setAlign(selFig, btn.dataset.a);
  else if (btn.dataset.up) {
    if (selFig.dataset.align === "free")
      setFree(selFig, selFig.offsetLeft, selFig.offsetTop + 40 * Number(btn.dataset.up));
    else moveFigure(selFig, Number(btn.dataset.up));
  } else if (btn.dataset.z) {
    const w = selFig.getBoundingClientRect().width * Number(btn.dataset.z);
    selFig.style.width = Math.max(60, Math.min(editor.clientWidth, w)) + "px";
  } else if (btn.dataset.w) {
    selFig.style.width = btn.dataset.w + "%";
    if (selFig.dataset.align === "free") selFig.style.left = "0%";
  } else if (btn.dataset.del) {
    selFig.remove();
    selectFigure(null);
    scheduleSave();
    return;
  }
  if (selFig.dataset.align === "free")
    setFree(selFig, selFig.offsetLeft, selFig.offsetTop);
  figChanged();
});
overlay.querySelectorAll(".rz").forEach((h) =>
  h.addEventListener("pointerdown", (event) => {
    if (!selFig) return;
    event.preventDefault();
    h.setPointerCapture(event.pointerId);
    hoverOnly = false;
    overlay.classList.remove("hover-only");
    const startX = event.clientX;
    const startW = selFig.getBoundingClientRect().width;
    const left = h.dataset.h.includes("w");
    const free = selFig.dataset.align === "free";
    const fig = selFig;
    const startLeft = free ? fig.offsetLeft : 0;
    const maxW = free
      ? left
        ? startLeft + startW
        : editor.clientWidth - startLeft
      : editor.clientWidth;
    const move = (e) => {
      const dx = (left ? -1 : 1) * (e.clientX - startX);
      const w = Math.max(60, Math.min(maxW, startW + dx));
      fig.style.width = w + "px";
      if (free && left)
        fig.style.left = (((startLeft + startW - w) / editor.clientWidth) * 100).toFixed(2) + "%";
      placeOverlay();
    };
    const up = () => {
      h.removeEventListener("pointermove", move);
      h.removeEventListener("pointerup", up);
      fig.style.width = ((fig.offsetWidth / editor.clientWidth) * 100).toFixed(2) + "%";
      placeOverlay();
      scheduleSave();
    };
    h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", up);
  }),
);
/* نقل الصورة بالسحب إلى أي مكان فاضي في الصفحة (موضع حر بنسب مئوية = متجاوب) */
editor.addEventListener("pointerdown", (event) => {
  const fig = event.target.closest && event.target.closest("figure.image-note");
  if (!fig || event.button !== 0) return;
  hoverOnly = false;
  overlay.classList.remove("hover-only");
  selectFigure(fig);
  const startX = event.clientX;
  const startY = event.clientY;
  const r0 = fig.getBoundingClientRect();
  const gx = startX - r0.left;
  const gy = startY - r0.top;
  const er0 = editor.getBoundingClientRect();
  const offX = r0.left - er0.left;
  const offY = r0.top - er0.top;
  let dragging = false;
  const move = (e) => {
    if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
      dragging = true;
      fig.classList.add("moving");
      if (fig.parentElement !== editor) editor.insertBefore(fig, topBlock(fig));
      setFree(fig, offX, offY);
    }
    if (!dragging) return;
    e.preventDefault();
    const er = editor.getBoundingClientRect();
    setFree(fig, e.clientX - er.left - gx, e.clientY - er.top - gy);
    placeOverlay();
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    fig.classList.remove("moving");
    if (dragging) {
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 50);
      hoverOnly = false;
      overlay.classList.remove("hover-only");
      scheduleSave();
    }
    placeOverlay();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
});
editor.addEventListener("dragstart", (event) => {
  if (event.target.closest && event.target.closest("figure.image-note"))
    event.preventDefault();
});
editor.addEventListener("input", placeOverlay);
window.addEventListener("resize", placeOverlay);
$(".canvas").addEventListener("scroll", placeOverlay);

/* خط الصفحة A4 (خافت) */
if (window.ResizeObserver)
  new ResizeObserver(() => {
    paperEl.style.setProperty("--pg", (paperEl.offsetWidth * 1.4142).toFixed(1) + "px");
    placeOverlay();
  }).observe(paperEl);
editor.addEventListener("paste", handleEditorPaste);
editor.addEventListener("drop", handleEditorDrop);
editor.addEventListener("dragover", (event) => {
  const types = event.dataTransfer && event.dataTransfer.types;
  if (types && Array.from(types).includes("Files")) event.preventDefault();
});
window.addEventListener("beforeunload", () => {
  if (!currentUser) return;
  syncActive();
  try {
    localStorage.setItem(storeKey(), JSON.stringify(state));
  } catch (error) {}
});
renderAll();

const authBox = document.getElementById("authBox");
const appBox = document.getElementById("appBox");
const emailInput = document.getElementById("emailInput");
const passwordInput = document.getElementById("passwordInput");
const authMessage = document.getElementById("authMessage");
const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");

function authError(code) {
  const map = {
    "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة",
    "auth/missing-password": "اكتب كلمة المرور",
    "auth/weak-password": "كلمة المرور ضعيفة (6 أحرف على الأقل)",
    "auth/email-already-in-use": "هذا البريد مسجل من قبل، سجّل الدخول بدلاً من ذلك",
    "auth/invalid-credential": "البريد أو كلمة المرور غير صحيحة",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد",
    "auth/wrong-password": "كلمة المرور غير صحيحة",
    "auth/too-many-requests": "محاولات كثيرة، حاول لاحقاً",
    "auth/network-request-failed": "تعذر الاتصال بالإنترنت",
  };
  return map[code] || "حدث خطأ غير متوقع، حاول مرة أخرى";
}
async function runAuth(action) {
  authMessage.textContent = "";
  const email = emailInput.value.trim();
  const password = passwordInput.value;
  if (!email || !password) {
    authMessage.textContent = "اكتب البريد الإلكتروني وكلمة المرور";
    return;
  }
  loginBtn.disabled = registerBtn.disabled = true;
  try {
    await action(auth, email, password);
  } catch (error) {
    authMessage.textContent = authError(error.code);
  } finally {
    loginBtn.disabled = registerBtn.disabled = false;
  }
}
registerBtn.addEventListener("click", () => runAuth(createUserWithEmailAndPassword));
loginBtn.addEventListener("click", () => runAuth(signInWithEmailAndPassword));
passwordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") loginBtn.click();
});
document.getElementById("signOutBtn").addEventListener("click", async () => {
  clearTimeout(saveTimer);
  syncActive();
  persist();
  await saveUserNote();
  signOut(auth);
});

let cloudTimer = null;
function scheduleCloudSave() {
  if (!currentUser) return;
  clearTimeout(cloudTimer);
  cloudTimer = window.setTimeout(saveUserNote, 1500);
}
async function saveUserNote() {
  if (!currentUser) return;
  const uid = currentUser.uid;
  const payload = JSON.stringify(state);
  if (payload.length > 900000) {
    setSaveState("محفوظ محلياً فقط: الحجم كبير للمزامنة (صور/صوت)");
    return;
  }
  try {
    await setDoc(doc(db, "notes", uid), {
      state: JSON.parse(payload),
      updatedAt: new Date(),
    });
    if (currentUser && currentUser.uid === uid) setSaveState("تمت المزامنة ✓");
  } catch (error) {
    console.error(error);
    setSaveState("تعذرت المزامنة، محفوظ محلياً");
  }
}
async function loadUserNote(user) {
  currentUser = user;
  let local = null;
  try {
    local = JSON.parse(localStorage.getItem(storeKey()));
  } catch (error) {}
  let cloud = null;
  try {
    const snap = await getDoc(doc(db, "notes", user.uid));
    if (snap.exists() && snap.data().state) cloud = snap.data().state;
  } catch (error) {
    console.error(error);
    setSaveState("تعذر الاتصال بالسحابة، يعمل محلياً");
  }
  if (!stampOf(local) && !stampOf(cloud)) {
    // أول حساب على هذا المتصفح يرث ملاحظات النسخة القديمة (قبل تسجيل الدخول)
    try {
      if (!localStorage.getItem("pro_arabic_notes_migrated")) {
        const legacy = JSON.parse(localStorage.getItem(STORE_KEY));
        if (stampOf(legacy)) local = legacy;
        localStorage.setItem("pro_arabic_notes_migrated", user.uid);
      }
    } catch (error) {}
  }
  const best = stampOf(cloud) > stampOf(local) ? cloud : local || cloud;
  state = stampOf(best) ? best : defaultState();
  activeId = state.activeId || state.subjects[0].id;
  renderAll();
  if (best === local || !stampOf(best)) persist();
  else setSaveState("تمت المزامنة ✓");
}
onAuthStateChanged(auth, async (user) => {
  if (user) {
    authBox.style.display = "none";
    appBox.style.display = "block";
    await loadUserNote(user);
  } else {
    currentUser = null;
    state = defaultState();
    activeId = state.activeId;
    renderAll();
    passwordInput.value = "";
    authBox.style.display = "grid";
    appBox.style.display = "none";
  }
});
