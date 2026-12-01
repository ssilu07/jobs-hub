const JobEngine = require("../lib/job_engine.js");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  try {
    const role = String(req.query?.role || "Senior Android Developer").trim();
    const location = String(req.query?.location || "Delhi NCR").trim();
    const skillsStr = String(req.query?.skills || "").trim();
    const skills = skillsStr ? skillsStr.split(",").map(s => s.trim()).filter(Boolean) : [];

    const jobs = await JobEngine.fetchLiveMatchingJobs(role, location, { skills }, []);
    const counts = JobEngine.getCategoryCounts(jobs);

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=120, stale-while-revalidate=180");
    return res.end(JSON.stringify({
      ok: true,
      role,
      location,
      fetchedAt: new Date().toISOString(),
      counts,
      jobs
    }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ ok: false, error: err.message || "Job fetch failed" }));
  }
};
