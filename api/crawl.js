const FreelanceCrawler = require("../lib/freelance_crawler.js");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const query = String(req.query?.query || "").trim();
    const maxAgeDays = Math.min(30, Math.max(1, Number(req.query?.maxAgeDays) || 14));
    const excludeRaw = String(req.query?.excludeIds || "").trim();
    const dismissedIds = excludeRaw ? excludeRaw.split(",").map(s => s.trim()).filter(Boolean) : [];

    const result = await FreelanceCrawler.crawlAllLiveProjects({
      query,
      maxAgeDays,
      dismissedIds
    });

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=90, stale-while-revalidate=120");
    return res.end(JSON.stringify({ ok: true, ...result }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message || "Crawl failed" }));
  }
};
