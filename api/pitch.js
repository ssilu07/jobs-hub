const FreelanceCrawler = require("../lib/freelance_crawler.js");

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", chunk => { raw += chunk; });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); } catch (_) { resolve({}); }
    });
  });
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Gemini-Key");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const body = await readJsonBody(req);
    const project = body.project || {};
    const profile = body.profile || {};
    const geminiKey = String(req.headers["x-gemini-key"] || body.geminiKey || process.env.GEMINI_API_KEY || "").trim();

    let pitch = FreelanceCrawler.generateProposalDraft(project, profile);
    let enhancedByAi = false;

    // Optional live Gemini API enhancement if user configured a key
    if (geminiKey) {
      try {
        const prompt = `Write a concise, high-converting, human-sounding freelance bid proposal (120-165 words, no fluff, no buzzwords) for this project:
Title: ${project.title || ""}
Description: ${project.fullDescription || project.description || ""}
Skills: ${(project.skills || []).join(", ")}
Budget: ${project.budgetDisplay || "Open"}
Candidate: ${profile.basicInfo?.fullName || "Sumit Singh"}, ${profile.workExperience?.yearsOfExperience || "4+"} years experience (${profile.workExperience?.currentRole || "Senior Android & Mobile Developer"}).
Portfolio: ${profile.basicInfo?.portfolio || ""}
GitHub: ${profile.basicInfo?.gitHub || ""}
Keep it direct, mention 2-3 specific technical steps for this exact requirement, and end with one short clarifying question.`;

        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.65, maxOutputTokens: 350 }
            }),
            signal: AbortSignal.timeout(9000)
          }
        );

        if (gRes.ok) {
          const gData = await gRes.json();
          const aiText = gData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (aiText && aiText.length > 40) {
            pitch = aiText;
            enhancedByAi = true;
          }
        }
      } catch (_) {}
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: true, pitch, enhancedByAi }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message }));
  }
};
