/* ==========================================================================
   دستیار برنامه‌نویسی هوشمند — AI SERVICE LAYER (فرانت‌اند)
   کلید هوش مصنوعی اینجا نیست؛ فقط روی سرور (Render) نگهداری می‌شود.
   فقط آدرس سرور را پایین قرار بده.
   ========================================================================== */

/** آدرس سرور Render بعد از دیپلوی، مثلاً: https://hub-hub-api.onrender.com/api/ai */
const AI_BACKEND_URL = "https://hub-hub.onrender.com/api/ai";

async function getAIResponse(userText, section, past = [], image) {
  if (!AI_BACKEND_URL || AI_BACKEND_URL.includes("YOUR-SERVICE-NAME")) {
    await new Promise((r) => setTimeout(r, 600));
    return (
      "پیام شما دریافت شد: «" + userText + "»\n\n" +
      "[سرور هوش مصنوعی هنوز وصل نشده. آدرس Render را در src/ai-service.js قرار بده.]"
    );
  }

  try {
    const res = await fetch(AI_BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: userText,
        section,
        image,
        history: past.slice(-6).map((m) => ({ role: m.role, text: m.text.slice(-4000) })),
      }),
    });

    if (res.status === 429) {
      return "شمار درخواست‌ها زیاد بود. لطفاً یک دقیقه‌ی دیگر دوباره بکوشید.";
    }
    if (!res.ok) {
      return "در حال حاضر امکان اتصال به هوش مصنوعی نیست (کد " + res.status + "). لطفاً دوباره تلاش کنید.";
    }

    const data = await res.json();
    let out = (data.reply || "").trim() || "پاسخی دریافت نشد. لطفاً دوباره تلاش کنید.";
    if (data.finishReason === "length") {
      out += "\n\n⚠️ پاسخ به‌خاطر طولانی بودن ناتمام مانده است. برای پروژه‌های بزرگ، ایده را در چند پیام کوتاه‌تر بفرستید.";
    }
    return out;
  } catch (err) {
    return "اتصال به سرور برقرار نشد. اگر سرور چند دقیقه بیکار بوده، نخستین پاسخ ممکن است تا یک دقیقه زمان ببرد؛ دوباره تلاش کنید.";
  }
}
