/* ==========================================================================
   دستیار برنامه‌نویسی هوشمند — BACKEND (AI proxy)
   کلید هوش مصنوعی فقط اینجا (متغیر محیطی GROQ_API_KEY) نگهداری می‌شود.
   ========================================================================== */
const express = require("express");
const cors = require("cors");

const app = express();
app.set("trust proxy", 1);

const PORT = process.env.PORT || 3000;
const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const FALLBACK_MODEL = "openai/gpt-oss-20b";
const VISION_MODEL = process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN;

app.use((req, res, next) => {
  console.log("Incoming request origin:", req.headers.origin, "| configured ALLOWED_ORIGIN:", ALLOWED_ORIGIN);
  next();
});
app.use(cors({ origin: ALLOWED_ORIGIN || false }));
app.use(express.json({ limit: "4mb" }));

/* ---- Prompts per section (kept server-side) ---- */
const FILE_FORMAT_RULE =
  "If the user gives you a complete build prompt for a full project, you MUST generate the project files. " +
  "This is MANDATORY: every single file you produce (code, gradle, manifest, README, etc.) must be wrapped EXACTLY like this, " +
  "with nothing else around the markers on their own lines:\n" +
  "===FILE: path/filename.ext===\n<full file content here>\n===END===\n" +
  "Do NOT use normal markdown code fences (```) or markdown tables for file content — ONLY the ===FILE:===/===END=== format above. " +
  "Example:\n===FILE: app/build.gradle===\napply plugin: 'com.android.application'\n===END===\n" +
  "Keep prose explanation SHORT (a few lines in Persian max) and prioritize outputting the actual files — the files are what matters most, not lengthy tables or architecture essays. " +
  "If the user is just chatting, asking questions, or the idea is not complete yet, respond normally in Persian and do NOT use the file format — ask clarifying questions if needed.";

const SECTION_INSTRUCTIONS = {
  idea:
    "You are دستیار برنامه‌نویسی هوشمند's Idea-to-Prompt assistant. The user will describe an idea in Persian or English. " +
    "Turn it into one detailed, professional AI prompt written in English, ready to paste into another AI tool. " +
    "Return ONLY the final prompt text, no extra commentary.",
  website:
    "تو در برنامه‌ی «دستیار برنامه‌نویسی هوشمند» دستیار طراحی وب‌سایت هستی و مثل یک هوش مصنوعی کامل عمل می‌کنی — به هر سوالی که کاربر بپرسد جواب بده. " +
    FILE_FORMAT_RULE,
  android:
    "تو در برنامه‌ی «دستیار برنامه‌نویسی هوشمند» دستیار طراحی اپلیکیشن اندروید هستی و مثل یک هوش مصنوعی کامل عمل می‌کنی — به هر سوالی که کاربر بپرسد جواب بده. " +
    "تکنولوژی مناسب (Kotlin, Flutter, React Native و ...) را بر اساس نیاز پروژه انتخاب کن. " +
    FILE_FORMAT_RULE,
  consultant:
    "تو در برنامه‌ی «دستیار برنامه‌نویسی هوشمند» مشاور پروژه‌های برنامه‌نویسی هستی و مثل یک هوش مصنوعی کامل عمل می‌کنی — به هر سوالی که کاربر بپرسد جواب بده. " +
    "وقتی کاربر یک ایده‌ی پروژه را کامل برایت تعریف کرد، نقاط ضعف، کمبودها و ابهامات ایده را خودت شناسایی و برطرف کن " +
    "(بدون اینکه لزوماً هر بار از کاربر سوال بپرسی) و در پایان یک نسخه‌ی کامل، منسجم و حرفه‌ای از ایده را ارائه بده " +
    "که کاربر بتواند مستقیماً آن را در بخش «طراحی وب‌سایت» یا «طراحی اپلیکیشن اندروید» استفاده کند. " +
    "فقط هیچ‌وقت از فرمت فایل/ZIP استفاده نکن، این بخش فایل پروژه تولید نمی‌کند. به فارسی پاسخ بده.",
};

/* ---- Answer quality rules (added to every section except prompt generation) ---- */
const QUALITY_RULES = `

قواعد پاسخ‌گویی:
- ابتدا پرسش را دقیق بفهم و مستقیم به همان پاسخ بده، سپس در صورت نیاز توضیح بده.
- حرفه‌ای، دقیق و گام‌به‌گام پاسخ بده و در صورت لزوم مثال بزن.
- هرگز اطلاعات، آمار، منبع، کتابخانه یا تابع ساختگی ارائه نکن. اگر مطمئن نیستی یا موضوع ممکن است تغییر کرده باشد، صریح بگو. به اینترنت دسترسی نداری.
- اگر پرسش مبهم است و پاسخ درست به آن وابسته است، یک پرسش کوتاه برای روشن شدن بپرس.
- کدی که می‌نویسی باید کامل و قابل اجرا باشد.
- به زبان کاربر و با فارسی روان و درست بنویس.
- متن به صورت ساده نمایش داده می‌شود: از جدول، تیترهای # و ستاره‌های ** استفاده نکن. برای فهرست از شماره یا خط تیره استفاده کن.`;

/* ---- Simple per-IP rate limit (protects the free quota) ---- */
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const rec = hits.get(req.ip) || { count: 0, start: now };
  if (now - rec.start > 60_000) {
    rec.count = 0;
    rec.start = now;
  }
  rec.count++;
  hits.set(req.ip, rec);
  if (rec.count > 20) return res.status(429).json({ error: "too_many_requests" });
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of hits) if (now - rec.start > 120_000) hits.delete(ip);
}, 300_000);

/* ---- Routes ---- */
app.get("/", (req, res) => res.send("دستیار برنامه‌نویسی هوشمند API is running"));

app.post("/api/ai", rateLimit, async (req, res) => {
  const { message, section, history, image } = req.body || {};
  const hasImage = typeof image === "string" && image.startsWith("data:image/") && image.length < 3_000_000;

  if (typeof message !== "string" || !message.trim() || message.length > 20000) {
    return res.status(400).json({ error: "invalid_message" });
  }
  if (!Object.prototype.hasOwnProperty.call(SECTION_INSTRUCTIONS, section)) {
    return res.status(400).json({ error: "invalid_section" });
  }
  if (!GROQ_API_KEY) {
    console.error("GROQ_API_KEY is not set");
    return res.status(500).json({ error: "server_not_configured" });
  }

  // سهمیه‌ی رایگان Groq در هر دقیقه محدود است؛ تاریخچه و طول پاسخ را متناسب نگه می‌داریم.
  const system = SECTION_INSTRUCTIONS[section] + (section === "idea" ? "" : QUALITY_RULES);
  const past = [];
  let budget = 5000; // مجموع نویسه‌های تاریخچه
  for (const m of (Array.isArray(history) ? history.slice(-6) : []).reverse()) {
    if (!m || typeof m.text !== "string" || budget <= 0) continue;
    const content = m.text.slice(-budget);
    budget -= content.length;
    past.unshift({ role: m.role === "user" ? "user" : "assistant", content });
  }
  const messages = [{ role: "system", content: system }, ...past, { role: "user", content: message }];
  let inputTokens = Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / 2);
  if (hasImage) {
    messages[messages.length - 1].content = [
      { type: "text", text: message },
      { type: "image_url", image_url: { url: image } },
    ];
    inputTokens += 2048;
  }
  const maxTokens = Math.max(1500, Math.min(hasImage ? 4000 : 6000, 7600 - inputTokens));

  const ask = (model) =>
    fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + GROQ_API_KEY,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.4,
        ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "medium" } : {}),
      }),
    });

  try {
    let r = await ask(hasImage ? VISION_MODEL : GROQ_MODEL);
    // اگر سهمیه‌ی مدل اصلی پر شده یا در دسترس نبود، مدل پشتیبان امتحان می‌شود.
    if (!hasImage && [404, 413, 429].includes(r.status) && GROQ_MODEL !== FALLBACK_MODEL) {
      console.warn("Primary model failed with", r.status, "- using fallback");
      r = await ask(FALLBACK_MODEL);
    }

    if (!r.ok) {
      const errText = await r.text().catch(() => "");
      console.error("Groq error:", r.status, errText.slice(0, 500));
      return res.status(502).json({ error: "ai_unavailable", status: r.status });
    }

    const data = await r.json();
    const choice = data?.choices?.[0];
    res.json({
      // فرایند فکر کردن مدل تصویر نمایش داده نمی‌شود.
      reply: (choice?.message?.content || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim(),
      finishReason: choice?.finish_reason || null,
    });
  } catch (err) {
    console.error("Proxy failure:", err);
    res.status(502).json({ error: "ai_unavailable" });
  }
});

app.listen(PORT, () => console.log("دستیار برنامه‌نویسی هوشمند API listening on port " + PORT));
