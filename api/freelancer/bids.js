module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Freelancer-Token");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  const token = String(req.headers["x-freelancer-token"] || process.env.FREELANCER_OAUTH_TOKEN || "").trim();
  if (!token) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: "Freelancer.com OAuth Token required." }));
  }

  try {
    let bidderId = Number(req.query?.bidderId);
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
        return res.end(JSON.stringify({ ok: false, error: selfJson?.message || "Invalid Freelancer token." }));
      }
    }

    const bidsRes = await fetch(
      `https://www.freelancer.com/api/projects/0.1/bids/?bidders[]=${bidderId}&limit=100`,
      {
        headers: { "freelancer-oauth-v1": token, "Accept": "application/json" },
        signal: AbortSignal.timeout(10000)
      }
    );
    const bidsJson = await bidsRes.json();
    if (!bidsRes.ok || bidsJson.status !== "success") {
      res.statusCode = bidsRes.status || 400;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: bidsJson?.message || "Could not fetch Freelancer bids." }));
    }

    const rawBids = bidsJson.result?.bids || [];
    const projectIds = [...new Set(rawBids.map(b => b.project_id).filter(Boolean))];

    // Fetch project titles/URLs in batch for tracker sync
    const projectsMap = {};
    if (projectIds.length > 0) {
      const chunk = projectIds.slice(0, 50);
      const q = chunk.map(id => `projects[]=${id}`).join("&");
      const pr = await fetch(`https://www.freelancer.com/api/projects/0.1/projects/?${q}`, {
        headers: { "freelancer-oauth-v1": token, "Accept": "application/json" },
        signal: AbortSignal.timeout(9000)
      });
      if (pr.ok) {
        const pj = await pr.json();
        for (const p of (pj.result?.projects || [])) {
          projectsMap[p.id] = p;
        }
      }
    }

    const bids = rawBids.map(b => {
      const p = projectsMap[b.project_id] || {};
      const seo = p.seo_url ? String(p.seo_url).replace(/^\/+/, "") : "";
      return {
        id: `flc-${b.project_id}`,
        projectId: b.project_id,
        bidId: b.id,
        title: p.title || `Freelancer Project #${b.project_id}`,
        url: seo ? `https://www.freelancer.com/projects/${seo}` : `https://www.freelancer.com/projects/${b.project_id}/details`,
        amount: b.amount,
        period: b.period,
        awardStatus: b.award_status || null,
        projectStatus: p.frontend_project_status || p.status || "active",
        submittedAt: b.time_submitted ? new Date(b.time_submitted * 1000).toISOString() : new Date().toISOString()
      };
    });

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: true, bidderId, count: bids.length, bids }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message }));
  }
};
