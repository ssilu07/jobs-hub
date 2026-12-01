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
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Freelancer-Token");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  const token = String(req.headers["x-freelancer-token"] || process.env.FREELANCER_OAUTH_TOKEN || "").trim();
  if (!token) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: "Freelancer.com OAuth Token required. Add it in Profile & API Keys." }));
  }

  // GET: Fetch active client message threads + latest messages
  if (req.method === "GET") {
    try {
      const threadId = req.query?.threadId;
      if (threadId) {
        const mr = await fetch(
          `https://www.freelancer.com/api/messages/0.1/messages/?threads[]=${encodeURIComponent(threadId)}&limit=30&user_details=true`,
          {
            headers: { "freelancer-oauth-v1": token, "Accept": "application/json" },
            signal: AbortSignal.timeout(9000)
          }
        );
        const mj = await mr.json();
        if (!mr.ok || mj.status !== "success") {
          res.statusCode = mr.status || 400;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          return res.end(JSON.stringify({ ok: false, error: mj.message || "Could not load messages" }));
        }
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({
          ok: true,
          messages: mj.result?.messages || [],
          users: mj.result?.users || {}
        }));
      }

      const tr = await fetch(
        "https://www.freelancer.com/api/messages/0.1/threads/?limit=25&context_details=true&message_count=true&unread_count=true&user_details=true",
        {
          headers: { "freelancer-oauth-v1": token, "Accept": "application/json" },
          signal: AbortSignal.timeout(9000)
        }
      );
      const tj = await tr.json();
      if (!tr.ok || tj.status !== "success") {
        res.statusCode = tr.status || 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({ ok: false, error: tj.message || "Could not load inbox threads" }));
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({
        ok: true,
        threads: tj.result?.threads || [],
        users: tj.result?.users || {}
      }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  }

  // POST: Send reply to a Freelancer.com client thread
  if (req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const threadId = Number(body.threadId);
      const message = String(body.message || "").trim();
      if (!threadId || !message) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({ ok: false, error: "threadId and message are required." }));
      }

      const form = new URLSearchParams();
      form.set("message", message);

      const sr = await fetch(`https://www.freelancer.com/api/messages/0.1/threads/${threadId}/messages/`, {
        method: "POST",
        headers: {
          "freelancer-oauth-v1": token,
          "Content-Type": "application/x-www-form-urlencoded",
          "Accept": "application/json"
        },
        body: form.toString(),
        signal: AbortSignal.timeout(9000)
      });
      const sj = await sr.json();
      if (!sr.ok || sj.status !== "success") {
        res.statusCode = sr.status || 400;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({ ok: false, error: sj.message || "Failed to send message" }));
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: true, result: sj.result }));
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  }

  res.statusCode = 405;
  res.end();
};
