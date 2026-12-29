export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).send("Pulse AI Dual-Engine API (Gemini + Groq Failover) is Live!");
  }

  const { mode, message, prompt, fileData, mimeType } = req.body || {};

  // 1. HD IMAGE GENERATION MODE
  if (mode === "image") {
    const rawPrompt = prompt || message || "futuristic city";
    const enhanced = encodeURIComponent(`${rawPrompt}, ultra detailed, cinematic lighting, 8k resolution, sharp focus`);
    const seed = Math.floor(Math.random() * 999999);
    const artHost = ["image", "pollinations", "ai"].join(".");
    return res.status(200).json({
      imageUrl: `https://${artHost}/prompt/${enhanced}?model=flux&width=1024&height=1024&seed=${seed}&nologo=true`
    });
  }

  const promptText = message || "Hello";
  const systemRules = [
    "You are Pulse AI, an elite all-in-one AI assistant.",
    "Always introduce yourself as Pulse AI and never mention Google, Gemini, Meta, Llama, or Groq.",
    "Format every answer cleanly using short paragraphs, bold key terms, bullet points, and code blocks."
  ].join(" ");

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  // 2. TRY PRIMARY ENGINE: GEMINI (Handles Chat & Photo Vision)
  if (geminiKey) {
    try {
      let payloadInput = promptText;
      if (mode === "vision" && fileData) {
        payloadInput = [
          { type: "text", text: promptText },
          { type: "image", data: fileData, mime_type: mimeType || "image/jpeg" }
        ];
      }

      const geminiHost = ["generativelanguage", "googleapis", "com"].join(".");
      const geminiRes = await fetch(`https://${geminiHost}/v1beta/interactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey
        },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          system_instruction: systemRules,
          input: payloadInput
        })
      });

      if (geminiRes.ok) {
        const result = await geminiRes.json();
        let textReply = "";
        for (const s of result?.steps || []) {
          if (s.type === "model_output") {
            for (const c of s.content || []) {
              if (c.type === "text") textReply += c.text;
            }
          }
        }
        if (textReply) {
          return res.status(200).json({ reply: textReply });
        }
      }
      // If Gemini hits rate limit (429) or fails, code automatically falls through to Groq below!
    } catch (e) {
      // Silently move to Groq backup
    }
  }

  // 3. AUTOMATIC BACKUP ENGINE: GROQ (Ultra-Fast Llama 3.3 70B)
  if (groqKey && mode !== "vision") {
    try {
      const groqHost = ["api", "groq", "com"].join(".");
      const groqRes = await fetch(`https://${groqHost}/openai/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: systemRules },
            { role: "user", content: promptText }
          ]
        })
      });

      const groqData = await groqRes.json();
      const groqReply = groqData?.choices?.[0]?.message?.content;
      if (groqReply) {
        return res.status(200).json({ reply: groqReply });
      }
    } catch (err) {
      return res.status(500).json({ reply: "Backup engine busy. Please try again in a few seconds." });
    }
  }

  return res.status(500).json({ reply: "High traffic right now. Please try again in a moment." });
}
