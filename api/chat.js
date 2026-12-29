export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).send("Pulse AI Vercel API is Live 24/7!");
  }

  const { mode, message, prompt, fileData, mimeType } = req.body || {};

  // 1. IMAGE GENERATION MODE
  if (mode === "image") {
    const rawPrompt = prompt || message || "futuristic city";
    const enhanced = encodeURIComponent(`${rawPrompt}, ultra detailed, cinematic lighting, 8k resolution, sharp focus`);
    const seed = Math.floor(Math.random() * 999999);
    const artHost = ["image", "pollinations", "ai"].join(".");
    return res.status(200).json({
      imageUrl: `https://${artHost}/prompt/${enhanced}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`
    });
  }

  // 2. CHAT & VISION MODE
  try {
    const apiKey = (process.env.GEMINI_API_KEY || "").trim();
    if (!apiKey) {
      return res.status(500).json({ reply: "Error: GEMINI_API_KEY is missing in Vercel Environment Variables." });
    }

    const promptText = message || "Hello";
    const systemRules = [
      "You are Pulse AI, an elite all-in-one AI assistant.",
      "Always introduce yourself as Pulse AI and never mention Google or Gemini.",
      "Format every answer cleanly using short paragraphs, bold key terms, bullet points, and code blocks."
    ].join(" ");

    let payloadInput = promptText;
    if (mode === "vision" && fileData) {
      payloadInput = [
        { type: "text", text: promptText },
        { type: "image", data: fileData, mime_type: mimeType || "image/jpeg" }
      ];
    }

    const apiHost = ["generativelanguage", "googleapis", "com"].join(".");
    const response = await fetch(`https://${apiHost}/v1beta/interactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        model: "gemini-3.5-flash-lite",
        system_instruction: systemRules,
        input: payloadInput
      })
    });

    const result = await response.json();
    let textReply = "";
    for (const s of result?.steps || []) {
      if (s.type === "model_output") {
        for (const c of s.content || []) {
          if (c.type === "text") textReply += c.text;
        }
      }
    }

    return res.status(200).json({ reply: textReply || result?.error?.message || "No reply generated." });
  } catch (err) {
    return res.status(500).json({ reply: "Server Error: " + err.message });
  }
}
