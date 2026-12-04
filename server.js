#!/usr/bin/env node
/**
 * Local Dev & Production Server for Freelance & Job Command Center
 * Mirrors Vercel's /api/* serverless routes + serves /public static files with zero dependencies.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const API_ROUTES = {
  "/api/crawl": require("./api/crawl.js"),
  "/api/jobs": require("./api/jobs.js"),
  "/api/pitch": require("./api/pitch.js"),
  "/api/freelancer/me": require("./api/freelancer/me.js"),
  "/api/freelancer/bid": require("./api/freelancer/bid.js"),
  "/api/freelancer/bids": require("./api/freelancer/bids.js"),
  "/api/freelancer/messages": require("./api/freelancer/messages.js")
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  try {
    const parsed = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";

    // 1. Mount Vercel-compatible API handlers
    if (API_ROUTES[pathname]) {
      req.query = Object.fromEntries(parsed.searchParams.entries());
      return await API_ROUTES[pathname](req, res);
    }

    // 2. Serve static files from /public
    let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
      res.statusCode = 403;
      return res.end("Forbidden");
    }

    if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      filePath = path.join(PUBLIC_DIR, "index.html");
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`⚡ Freelance & Job Command Center running at http://127.0.0.1:${PORT}`);
});
