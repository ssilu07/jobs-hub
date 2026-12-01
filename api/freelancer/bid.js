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

  try {
    const body = await readJsonBody(req);
    const projectId = Number(String(body.projectId || "").replace(/^flc-/i, ""));
    const amount = Number(body.amount);
    const period = Math.max(1, Math.min(90, Number(body.period) || 5));
    const description = String(body.description || "").trim();
    const milestonePercentage = Math.max(10, Math.min(100, Number(body.milestonePercentage) || 100));

    if (!projectId || isNaN(projectId)) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: "Direct API bidding supports Freelancer.com project IDs." }));
    }
    if (!amount || amount <= 0 || !description) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: "Please provide a valid bid amount and proposal description." }));
    }

    // Resolve bidder_id via /self if not passed
    let bidderId = Number(body.bidderId);
    if (!bidderId) {
      const selfRes = await fetch("https://www.freelancer.com/api/users/0.1/self/", {
        headers: { "freelancer-oauth-v1": token, "Accept": "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      const selfJson = await selfRes.json();
      bidderId = Number(selfJson?.result?.id);
      if (!bidderId) {
        res.statusCode = 401;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        return res.end(JSON.stringify({ ok: false, error: selfJson?.message || "Could not verify Freelancer.com account from token." }));
      }
    }

    const bidRes = await fetch("https://www.freelancer.com/api/projects/0.1/bids/", {
      method: "POST",
      headers: {
        "freelancer-oauth-v1": token,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        project_id: projectId,
        bidder_id: bidderId,
        amount,
        period,
        milestone_percentage: milestonePercentage,
        description
      }),
      signal: AbortSignal.timeout(10000)
    });

    const bidJson = await bidRes.json();
    if (!bidRes.ok || bidJson.status !== "success") {
      res.statusCode = bidRes.status || 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({
        ok: false,
        error: bidJson.message || "Freelancer.com rejected the bid. Check your bid balance or project status.",
        details: bidJson
      }));
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({
      ok: true,
      bid: bidJson.result
    }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message }));
  }
};
