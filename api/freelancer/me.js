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
    return res.end(JSON.stringify({ ok: false, error: "Missing Freelancer.com OAuth token. Add it in Settings." }));
  }

  try {
    const r = await fetch("https://www.freelancer.com/api/users/0.1/self/?balance_details=true", {
      headers: {
        "freelancer-oauth-v1": token,
        "Accept": "application/json"
      },
      signal: AbortSignal.timeout(9000)
    });
    const data = await r.json();
    if (!r.ok || data.status !== "success") {
      res.statusCode = r.status || 401;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({ ok: false, error: data.message || "Invalid Freelancer.com OAuth token." }));
    }

    const u = data.result || {};
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({
      ok: true,
      user: {
        id: u.id,
        username: u.username,
        publicName: u.public_name || u.display_name || u.username,
        country: u.location?.country?.name || "",
        role: u.role || "freelancer"
      }
    }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message }));
  }
};
