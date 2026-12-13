/* ==========================================================================
   HUB HUB — APP LOGIC (auth, views, chat, history)
   منطق هوش مصنوعی جدا شده و در src/ai-service.js قرار دارد.
   ========================================================================== */

const SECTIONS = {
  website: {
    title: "طراحی وب‌سایت",
    cat: "website",
    catLabel: "🌐 پروژه‌های وب‌سایت",
    intro:
      "درود! من دستیار طراحی وب‌سایت هاب هاب هستم. خواسته‌ی خود را به‌طور کامل شرح دهید تا گام‌به‌گام آن را بسازیم.",
  },
  android: {
    title: "طراحی اپلیکیشن اندروید",
    cat: "android",
    catLabel: "📱 پروژه‌های اندروید",
    intro:
      "درود! من دستیار طراحی اپلیکیشن اندروید هاب هاب هستم. ویژگی‌های اپلیکیشن دلخواهتان را بازگویید تا پروژه را بسازیم.",
  },
  consultant: {
    title: "مشاور پروژه",
    cat: "consultant",
    catLabel: "👨‍💻 رایزنی‌ها",
    intro:
      "درود! من مشاور پروژه‌های شما در هاب هاب هستم. از ایده، معماری، فناوری یا دشواری‌های پروژه‌ی خود بگویید.",
  },
};

let currentSection = null;
let currentMessages = [];
let chatId = Date.now();
const liveChats = new Map();
const pending = new Set();

/* ---- Extract ===FILE: ...=== blocks and build a downloadable ZIP ---- */
function extractFiles(text) {
  const re = /===FILE:\s*(.+?)===\r?\n([\s\S]*?)===END===/g;
  const files = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    files.push({ path: m[1].trim(), content: m[2] });
  }
  if (files.length) return files;
  return extractFilesFallback(text);
}
/* Fallback: `filename.ext` heading followed by a ```code``` fence (in case the model used plain markdown) */
function extractFilesFallback(text) {
  const re = /`([\w./-]+\.\w{1,10})`[^\n]*\n+```[a-zA-Z0-9]*\n([\s\S]*?)```/g;
  const files = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    files.push({ path: m[1].trim(), content: m[2] });
  }
  return files;
}
function formatForDisplay(text) {
  return text
    .replace(/===FILE:\s*(.+?)===\r?\n/g, "📄 $1\n")
    .replace(/===END===\r?\n?/g, "\n");
}
async function downloadZip(i) {
  const files = extractFiles(currentMessages[i].text);
  if (!files.length || typeof JSZip === "undefined") return;
  const zip = new JSZip();
  files.forEach((f) => zip.file(f.path, f.content));
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "hubhub-project.zip";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
function downloadTxt(i) {
  const blob = new Blob([currentMessages[i].text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "hubhub-response.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function $(id) {
  return document.getElementById(id);
}
function showView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  $(name + "View").classList.add("active");
}
function goDashboard() {
  showView("dashboard");
}

/* ---- AUTH (local only — no backend, per current requirements) ---- */
function showForm(which) {
  $("loginForm").style.display = which === "login" ? "block" : "none";
  $("registerForm").style.display = which === "register" ? "block" : "none";
  $("loginErr").textContent = "";
  $("regErr").textContent = "";
}
function getUsers() {
  return JSON.parse(localStorage.getItem("hubhub_users") || "{}");
}

document.getElementById("registerForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const name = $("regName").value.trim();
  const email = $("regEmail").value.trim().toLowerCase();
  const pass = $("regPass").value;
  const pass2 = $("regPass2").value;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!name || !email || !pass || !pass2) {
    $("regErr").textContent = "لطفاً همه‌ی کادرها را تکمیل کنید.";
    return;
  }
  if (!emailOk) {
    $("regErr").textContent = "نشانی ایمیل معتبر نیست.";
    return;
  }
  if (pass !== pass2) {
    $("regErr").textContent = "رمز عبور با تکرار آن همخوانی ندارد.";
    return;
  }
  const users = getUsers();
  if (users[email]) {
    $("regErr").textContent = "با این ایمیل پیش‌تر ثبت‌نام شده است.";
    return;
  }
  users[email] = { name, pass };
  localStorage.setItem("hubhub_users", JSON.stringify(users));
  $("regErr").textContent = "";
  showForm("login");
});

document.getElementById("loginForm").addEventListener("submit", function (e) {
  e.preventDefault();
  const email = $("loginEmail").value.trim().toLowerCase();
  const pass = $("loginPass").value;
  const users = getUsers();
  if (!users[email] || users[email].pass !== pass) {
    $("loginErr").textContent = "ایمیل یا رمز عبور نادرست است.";
    return;
  }
  sessionStorage.setItem("hubhub_session", JSON.stringify({ email, name: users[email].name }));
  $("loginErr").textContent = "";
  enterApp();
});

function logout() {
  sessionStorage.removeItem("hubhub_session");
  closeDrawer();
  showView("auth");
  showForm("login");
}

function enterApp() {
  const s = JSON.parse(sessionStorage.getItem("hubhub_session") || "null");
  $("greetName").textContent = s ? "درود " + s.name + "، خوش آمدید" : "خوش آمدید";
  if (!localStorage.getItem("hubhub_onboarding_seen")) {
    onbIndex = 0;
    renderOnboarding();
    showView("onboarding");
  } else {
    showView("dashboard");
  }
}

/* ---- ONBOARDING SLIDES ---- */
const ONB_SLIDES = [
  { emoji: "💡", title: "مشاور پروژه", body: "ایده‌ای در سر دارید؟\nآن را با جزئیات، هدف‌ها و امکانات دلخواهتان با مشاور در میان بگذارید." },
  { emoji: "🧠", title: "سنجش و پرورش ایده", body: "کاستی‌ها و نکته‌های نیازمند بهبود شناسایی می‌شوند\nو پیشنهادهایی برای پختگی بیشتر دریافت می‌کنید." },
  { emoji: "🚀", title: "آماده‌سازی طرح", body: "ایده‌ی شما به طرحی کامل و منسجم بدل می‌شود\nکه آماده‌ی اجراست." },
  { emoji: "📱💻", title: "ساخت وب‌سایت یا اپلیکیشن", body: "طرح آماده را به بخش طراحی وب‌سایت یا اپلیکیشن اندروید ببرید و ساختن را آغاز کنید." },
  { emoji: "✨", title: "از اندیشه تا اجرا", body: "همه‌چیز فراهم است تا خیال شما به واقعیت بپیوندد." },
];
let onbIndex = 0;
function renderOnboarding() {
  const s = ONB_SLIDES[onbIndex];
  $("onbCard").innerHTML =
    `<div class="onb-emoji">${s.emoji}</div><h3>${s.title}</h3><p>${escapeHtml(s.body).replace(/\n/g, "<br>")}</p>`;
  $("onbDots").innerHTML = ONB_SLIDES.map((_, i) => `<span class="${i === onbIndex ? "active" : ""}"></span>`).join("");
  $("onbPrevBtn").style.visibility = onbIndex === 0 ? "hidden" : "visible";
  $("onbNextBtn").textContent = onbIndex === ONB_SLIDES.length - 1 ? "آغاز کنیم" : "بعدی";
}
function onbNext() {
  if (onbIndex < ONB_SLIDES.length - 1) {
    onbIndex++;
    renderOnboarding();
  } else {
    onbFinish();
  }
}
function onbPrev() {
  if (onbIndex > 0) {
    onbIndex--;
    renderOnboarding();
  }
}
function onbFinish() {
  localStorage.setItem("hubhub_onboarding_seen", "1");
  showView("dashboard");
}
(function init() {
  if (sessionStorage.getItem("hubhub_session")) enterApp();
})();

/* ---- DRAWER ---- */
function openDrawer() {
  $("drawer").classList.add("show");
  $("overlay").classList.add("show");
}
function closeDrawer() {
  $("drawer").classList.remove("show");
  $("overlay").classList.remove("show");
}
function openHistory() {
  renderHistory();
  showView("history");
}

/* ---- HISTORY ---- */
function getHistory() {
  return JSON.parse(localStorage.getItem("hubhub_history") || "{}");
}
function saveHistory(h) {
  localStorage.setItem("hubhub_history", JSON.stringify(h));
}

function renderHistory() {
  const h = getHistory();
  let html = "";
  Object.values(SECTIONS).forEach((sec) => {
    const items = h[sec.cat] || [];
    html += `<div class="hist-section"><h3>${sec.catLabel}</h3>`;
    if (items.length === 0) {
      html += `<div class="empty-note">هنوز گفت‌وگویی ثبت نشده است.</div>`;
    } else {
      items
        .slice()
        .reverse()
        .forEach((it, idx) => {
          const realIdx = items.length - 1 - idx;
          html += `<div class="hist-item" onclick="reopenHistory('${sec.cat}',${realIdx})">
          <div class="hist-top"><span>${escapeHtml(it.title)}</span><span class="date">${it.date}</span></div>
          <div class="hist-prev">${escapeHtml(it.preview)}</div></div>`;
        });
    }
    html += `</div>`;
  });
  $("historyBody").innerHTML = html;
}
function reopenHistory(cat, idx) {
  const h = getHistory();
  const item = h[cat][idx];
  const key = Object.keys(SECTIONS).find((k) => SECTIONS[k].cat === cat);
  currentSection = key;
  if (!item.id) {
    item.id = Date.now();
    saveHistory(h);
  }
  chatId = item.id;
  currentMessages = liveChats.get(chatId) || item.messages.slice();
  $("chatTitle").textContent = SECTIONS[key].title;
  renderMessages();
  showView("chat");
}

/* ---- CHAT ---- */
function openChat(key) {
  currentSection = key;
  chatId = Date.now();
  currentMessages = [{ role: "ai", text: SECTIONS[key].intro }];
  $("chatTitle").textContent = SECTIONS[key].title;
  renderMessages();
  showView("chat");
}
function clearChat() {
  chatId = Date.now();
  currentMessages = [{ role: "ai", text: SECTIONS[currentSection].intro }];
  renderMessages();
}
function renderMessages() {
  const box = $("messages");
  box.innerHTML = currentMessages
    .map((m, i) => {
      const hasFiles = m.role === "ai" && extractFiles(m.text).length > 0;
      const isLong = m.role === "ai" && !hasFiles && m.text.length > 600;
      const shownText = m.role === "ai" ? formatForDisplay(m.text) : m.text;
      return `
    <div class="msg ${m.role === "user" ? "user" : "ai"}">${escapeHtml(shownText)}
      ${
        m.role === "ai"
          ? `<div class="msg-actions">
        <button onclick="copyMsg(${i})">📋 کپی</button>
        ${isLong ? `<button onclick="downloadTxt(${i})">📄 دانلود TXT</button>` : ""}
      </div>${hasFiles ? `<button class="zip-cta" onclick="downloadZip(${i})">📦 دانلود ZIP پروژه</button>` : ""}`
          : ""
      }
    </div>`;
    })
    .join("");
  if (pending.has(currentMessages)) {
    box.insertAdjacentHTML("beforeend", '<div class="loading-dots">در حال اندیشیدن…</div>');
  }
  box.scrollTop = box.scrollHeight;
}
function escapeHtml(s) {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML;
}
function copyMsg(i) {
  navigator.clipboard && navigator.clipboard.writeText(currentMessages[i].text);
}

function sendMessage() {
  const input = $("chatInput");
  const text = input.value.trim();
  if (!text || pending.has(currentMessages)) return;
  const chat = { messages: currentMessages, section: currentSection, id: chatId };
  const past = chat.messages.slice(1);
  chat.messages.push({ role: "user", text });
  liveChats.set(chat.id, chat.messages);
  pending.add(chat.messages);
  input.value = "";
  renderMessages();

  getAIResponse(text, chat.section, past).then((reply) => {
    pending.delete(chat.messages);
    chat.messages.push({ role: "ai", text: reply });
    if (currentMessages === chat.messages) renderMessages();
    persistToHistory(chat);
  });
}

function persistToHistory(chat) {
  const h = getHistory();
  const cat = SECTIONS[chat.section].cat;
  h[cat] = h[cat] || [];
  const firstUser = chat.messages.find((m) => m.role === "user");
  const entry = {
    id: chat.id,
    title: firstUser.text.slice(0, 28),
    preview: chat.messages[chat.messages.length - 1].text.slice(0, 60),
    date: new Date().toLocaleDateString("fa-IR"),
    messages: chat.messages,
  };
  const i = h[cat].findIndex((x) => x.id === chat.id);
  if (i >= 0) h[cat][i] = entry;
  else h[cat].push(entry);
  saveHistory(h);
}

/* ---- SETTINGS ---- */
function setPref(name, value) {
  document.documentElement.dataset[name] = value;
  localStorage.setItem("hubhub_" + name, value);
  markPrefs();
}
function markPrefs() {
  document.querySelectorAll(".opt[data-theme], .opt[data-size]").forEach((b) => {
    const name = b.dataset.theme ? "theme" : "size";
    b.classList.toggle("on", b.dataset[name] === document.documentElement.dataset[name]);
  });
}
markPrefs();
function replayIntro() {
  onbIndex = 0;
  renderOnboarding();
  showView("onboarding");
}
let wipeArmed = false;
function wipeHistory() {
  const btn = $("wipeBtn");
  if (!wipeArmed) {
    wipeArmed = true;
    btn.textContent = "برای تأیید دوباره بزنید";
  } else {
    wipeArmed = false;
    localStorage.removeItem("hubhub_history");
    btn.textContent = "✅ تاریخچه پاک شد";
  }
}

/* ---- MIC (Web Speech API) ---- */
let recognition = null,
  listening = false;
function toggleMic() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    alert("مرورگر شما از میکروفون پشتیبانی نمی‌کند.");
    return;
  }
  if (listening) {
    recognition && recognition.stop();
    return;
  }
  recognition = new SR();
  recognition.lang = "fa-IR";
  recognition.onresult = (e) => {
    $("chatInput").value = e.results[0][0].transcript;
  };
  recognition.onstart = () => {
    listening = true;
    $("micBtn").classList.add("active");
  };
  recognition.onend = () => {
    listening = false;
    $("micBtn").classList.remove("active");
  };
  recognition.start();
}

/* ---- DASHBOARD SLIDER ---- */
let slideIndex = 0;
function renderSlide() {
  const s = ONB_SLIDES[slideIndex];
  $("slideEmoji").textContent = s.emoji;
  $("slideTitle").textContent = s.title;
  $("slideBody").textContent = s.body.replace(/\n/g, " ");
  $("slideDots").innerHTML = ONB_SLIDES.map(
    (_, i) => `<span class="${i === slideIndex ? "active" : ""}"></span>`
  ).join("");
  $("slide").animate([{ opacity: 0, transform: "translateX(-16px)" }, { opacity: 1, transform: "none" }], 350);
}
renderSlide();
setInterval(() => {
  slideIndex = (slideIndex + 1) % ONB_SLIDES.length;
  renderSlide();
}, 3000);
