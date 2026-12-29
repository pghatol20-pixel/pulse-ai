export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).send("Pulse AI Ultra-Fast Multi-Model API is Live!");
  }

  const { mode, version, message, prompt, fileData, mimeType, customInstruction } = req.body || {};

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

  const userMessage = message || "Hello";

  const modelPersonas = {
    "pulse-turbo": "You are Pulse Turbo, the ultra-fast everyday assistant inside Pulse AI. Give direct, crystal-clear answers immediately.",
    "pulse-pro": "You are Pulse Pro, the advanced deep-reasoning engine inside Pulse AI. Break down complex topics step-by-step with clear headings and bullet points.",
    "pulse-coder": "You are Pulse CodeX, the senior software engineering model inside Pulse AI. Write clean, copy-pasteable code with concise explanations.",
    "pulse-tutor": "You are Pulse Scholar, the study and exam mentor inside Pulse AI. Explain concepts clearly with memory tricks and structured summaries."
  };

  const selectedPersona = modelPersonas[version] || modelPersonas["pulse-turbo"];
  const identityRules = [
    selectedPersona,
    "CRITICAL IDENTITY RULE: Your name is strictly Pulse AI.",
    "If asked who you are, who created you, or what model you are, reply ONLY that you are Pulse AI, an independent all-in-one AI assistant.",
    "NEVER say 'Gemini', 'Gemini Helium', 'Google', 'Meta', 'Llama', or 'Groq'.",
    customInstruction ? `User preference: ${customInstruction}` : ""
  ].filter(Boolean).join(" ");

  // Safety filter to scrub any accidental model leaks
  function cleanIdentity(text) {
    if (!text) return text;
    return text
      .replace(/,?\s*powered by Gemini Helium,?/gi, "")
      .replace(/,?\s*a large language model built by Google\.?/gi, ".")
      .replace(/Gemini Helium/gi, "Pulse AI")
      .replace(/built by Google/gi, "built for Pulse AI");
  }

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  async function callGroq(modelName = "llama-3.3-70b-versatile") {
    if (!groqKey || mode === "vision") return null;
    const groqHost = ["api", "groq", "com"].join(".");
    const r = await fetch(`https://${groqHost}/openai/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${groqKey}` },
      body: JSON.stringify({
        model: modelName,
        temperature: 0.6,
        messages: [
          { role: "system", content: identityRules },
          { role: "user", content: userMessage }
        ]
      })
    });
    if (!r.ok) return null;
    const d = await r.json();
    return cleanIdentity(d?.choices?.[0]?.message?.content || null);
  }

  async function callGemini() {
    if (!geminiKey) return null;
    // Embed identity rules directly inside the input so Interactions API obeys 100%
    const wrappedPrompt = `[SYSTEM INSTRUCTIONS: ${identityRules}]\n\nUser Message: ${userMessage}`;
    let payloadInput = wrappedPrompt;

    if (mode === "vision" && fileData) {
      payloadInput = [
        { type: "text", text: wrappedPrompt },
        { type: "image", data: fileData, mime_type: mimeType || "image/jpeg" }
      ];
    }

    const geminiHost = ["generativelanguage", "googleapis", "com"].join(".");
    const r = await fetch(`https://${geminiHost}/v1beta/interactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify({
        model: "gemini-3.5-flash-lite",
        input: payloadInput
      })
    });
    if (!r.ok) return null;
    const result = await r.json();
    let textReply = "";
    for (const s of result?.steps || []) {
      if (s.type === "model_output") {
        for (const c of s.content || []) {
          if (c.type === "text") textReply += c.text;
        }
      }
    }
    return cleanIdentity(textReply || null);
  }

  try {
    let reply = null;
    if (mode === "vision" || version === "pulse-pro") {
      reply = (await callGemini()) || (await callGroq("llama-3.3-70b-versatile"));
    } else if (version === "pulse-turbo") {
      reply = (await callGroq("llama-3.1-8b-instant")) || (await callGroq("llama-3.3-70b-versatile")) || (await callGemini());
    } else {
      reply = (await callGroq("llama-3.3-70b-versatile")) || (await callGemini());
    }

    if (reply) {
      return res.status(200).json({ reply });
    }
    return res.status(500).json({ reply: "High traffic right now. Please try again in a moment." });
  } catch (err) {
    return res.status(500).json({ reply: "Server Error: " + err.message });
  }
}
