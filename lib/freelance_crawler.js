/**
 * FreelanceCrawler - Real-Time Multi-Source Freelance Project Crawler & Niche Classifier
 *
 * Crawls LIVE, CURRENTLY OPEN client requirements across global freelance platforms:
 *   1. Freelancer.com Active Projects API (status=active, frontend_project_status=open)
 *   2. PeoplePerHour Live Open Projects (main open feed only, never completed/expired)
 *   3. Twine Live Client Briefs (active remote projects)
 *   4. Remotive / Jobicy / RemoteOK Contract & Freelance Feeds
 *   5. GitHub Open Paid Bounties (open issues only)
 *
 * Strictly rejects completed, awarded, closed, expired, or stale listings.
 * Targets:
 *   - Mobile App Development (Android, iOS, Flutter, React Native — new builds, changes, bug fixes)
 *   - Bug Fixes & App Modifications (any mobile/web/tool quick fixes & updates)
 *   - Excel & Google Sheets Improvements (formulas, VBA, macros, dashboards, cleanup, automation)
 *   - AI-Buildable Software & Automation (AI apps, chatbots, web tools, scripts, scrapers, extensions)
 *
 * Works in Chrome Extension Popup, Service Worker (MV3), and Node.js.
 */

const FreelanceCrawler = (() => {
  // ---------------------------------------------------------------------------
  // 1. Freelancer.com Verified Skill/Job IDs (from /api/projects/0.1/jobs/search)
  // ---------------------------------------------------------------------------
  const FREELANCER_SKILL_BUCKETS = {
    mobile_app: [
      44,   // Mobile App Development
      59,   // Android
      2158, // Android App Development
      2160, // Android SDK
      1004, // Kotlin
      1315, // Flutter
      1314, // React Native
      58,   // iPhone
      1067, // iOS Development
      1552, // Mobile Development
      2924  // AI Mobile App Development
    ],
    excel_sheets: [
      55,   // Excel
      1035, // Excel VBA
      1045, // Excel Macros
      1658  // Google Sheets
    ],
    ai_buildable: [
      913,  // Artificial Intelligence
      2986, // AI Development
      2916, // AI Chatbot Development
      2917, // AI Chatbot
      2719, // OpenAI
      2791, // ChatGPT
      3380, // AI Automation
      3508, // AI Workflow Automation
      1977, // Automation
      95,   // Web Scraping
      2165, // API Integration
      414   // Google Chrome / Extensions
    ]
  };

  // ---------------------------------------------------------------------------
  // 2. Strict Anti-Completed, Anti-Spam & Niche Classification Patterns
  // ---------------------------------------------------------------------------
  const CLOSED_STATUS_REGEX = /\b(closed|completed|complete|awarded|filled|expired|frozen|cancelled|canceled|archived|draft|hired|no longer accepting|position filled|project ended)\b/i;

  const JUNK_NON_DEV_REGEX = /\b(e-?book|ghostwrit|copywrit|copy[- ]edit|blog post|article writ|write\b.{0,45}\barticle|content writ|voice ?over|voice artist|video edit|logo design|flyer|brochure|t-?shirt|packaging design|interior design|3d model|architectural|autocad|solidworks|revit|legal counsel|legal drafting|attorney|lawyer|tax return|bookkeep|accounting|telemarketer|cold call|cold calling|cold email|telesales|virtual assistants?|lead generation|email marketing|outreach campaign|creator outreach|influencer|real estate lead|business development|market research|scrap yard|price scout|field agent|appointment setter|commission only|instagram carousel|tiktok dancer|social media post|social media marketing|seo backlink|guest post|translation|translator|transcrib|subtitl|proofread|academic essay|thesis writ|homework|tutoring|resume writ|cv writing|data entry clerk|manual typing|pdf[- ]to[- ]word|word[- ]to[- ]pdf|captcha|mystery shop|business head|sales manager|recruiter|digital marketing|google ads|facebook ads|ppc campaign|unreal engine|unity game|onboarding specialist|screen replacement|research analyst|oee assessment|industrial engineer|questionnaire|sales calls?)\b/i;

  const JUNK_URL_SLUG_REGEX = /\/(copy-editing|email-marketing|lead-generation|digital-marketing|marketing-branding-sales|sales-calls|writing-translation|legal-services|social-media|sem-google-ads|accounting|sales|telemarketing|telesales|cold-calling|business-development|market-research|virtual-assistant|graphic-design|video-editing|customer-support)\//i;

  const MOBILE_APP_REGEX = /\b(android|kotlin|jetpack compose|android studio|play store|google play|apk|aab|ios app|iphone app|ipad app|swift|swiftui|xcode|app store|flutter|flutterflow|dart|react native|expo|mobile app|mobile application|phone app|hybrid app|cross[- ]platform (mobile |directory )?app|ios\s*[&/]\s*android|android\s*[&/]\s*ios|app developer|app development|mobile developer|mobile engineer|kmp|kotlin multiplatform|pos app|delivery app|booking app|handyman app|directory app|connected app|mobile pwa)\b/i;

  const BUG_FIX_CHANGE_REGEX = /\b(bug|bugs|bug ?fix|fix(es|ing)?|crash(es|ing)?|error|issue|troubleshoot|debug|patch|hotfix|change(s)?|modify|modification|update(s|d)?|upgrade|improve|improvement|enhance|enhancement|tweak|redesign|revamp|migrate|migration|resize|integrate|integration|add feature|add a feature|small task|quick fix|existing app|existing website|existing sheet|existing excel|broken|not working|slow performance|optimize|optimization|play store rejection|policy fix|sdk update|api level|target sdk|gradle|build error)\b/i;

  const EXCEL_SHEETS_REGEX = /\b(excel|spreadsheet|google sheets?|vba|macro(s)?|power query|power bi|pivot ?table|xlookup|vlookup|excel formula|formula(s)?|xlsx|xls\b|apps script|workbook|worksheet|excel tracker|excel dashboard|excel template|excel automation|financial model|inventory sheet|warehouse excel|stock tracker|excel clean|excel report|excel impro)\b/i;

  const AI_BUILDABLE_REGEX = /\b(ai\b|artificial intelligence|chatgpt|openai|claude|gemini|llm|rag\b|chatbot|voice agent|ai agent|automation|automate|workflow|n8n|zapier|make\.com|scraping|scraper|web scrap|crawler|bot\b|telegram bot|whatsapp bot|discord bot|chrome extension|browser extension|python script|api integration|webhook|dashboard|web app|saas|mvp|landing page|next\.?js|react\.?js|node\.?js|supabase|firebase|lovable|cursor|replit|micro[- ]app|internal tool|booking system|crm|management system|custom application|full[- ]stack|backend|rest api|website development|web application)\b/i;

  // Approximate USD conversion rates strictly for sorting by estimated value
  const CURRENCY_TO_USD = {
    USD: 1,
    EUR: 1.09,
    GBP: 1.28,
    AUD: 0.66,
    CAD: 0.72,
    SGD: 0.75,
    CHF: 1.13,
    NZD: 0.60,
    INR: 0.0118,
    HKD: 0.13,
    AED: 0.27
  };

  const CURRENCY_SIGNS = {
    USD: "$",
    EUR: "€",
    GBP: "£",
    INR: "₹",
    AUD: "A$",
    CAD: "C$",
    SGD: "S$",
    NZD: "NZ$"
  };

  // ---------------------------------------------------------------------------
  // 3. Utility Helpers
  // ---------------------------------------------------------------------------
  function stripHtml(text) {
    if (!text) return "";
    return String(text)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#039;|&#39;/gi, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function decodeHtmlEntities(str) {
    return stripHtml(str);
  }

  const COUNTRY_CODE_NAMES = {
    "us": "United States",
    "usa": "United States",
    "uk": "United Kingdom",
    "gb": "United Kingdom",
    "in": "India",
    "ca": "Canada",
    "au": "Australia",
    "de": "Germany",
    "fr": "France",
    "nl": "Netherlands",
    "sg": "Singapore",
    "ae": "UAE",
    "ie": "Ireland",
    "es": "Spain",
    "it": "Italy",
    "ch": "Switzerland",
    "se": "Sweden",
    "br": "Brazil",
    "il": "Israel",
    "sa": "Saudi Arabia",
    "nz": "New Zealand",
    "eu": "Europe",
    "pk": "Pakistan",
    "bd": "Bangladesh",
    "ph": "Philippines",
    "pl": "Poland",
    "my": "Malaysia",
    "id": "Indonesia",
    "jp": "Japan",
    "kr": "South Korea",
    "mx": "Mexico",
    "za": "South Africa"
  };

  function formatCountryDisplay(countryRaw, currencyCode = "") {
    const clean = (countryRaw || "").trim();
    const lower = clean.toLowerCase();
    const expanded = COUNTRY_CODE_NAMES[lower] || clean;
    const expLower = expanded.toLowerCase();

    if (expLower === "india" || expLower.includes("india")) {
      return { flag: "📍", name: "India", isIndia: true };
    }
    if (expanded) {
      return { flag: "🌍", name: expanded, isIndia: false };
    }
    if (currencyCode === "INR") {
      return { flag: "📍", name: "India", isIndia: true };
    }
    if (currencyCode === "GBP") {
      return { flag: "🌍", name: "United Kingdom", isIndia: false };
    }
    if (currencyCode === "EUR") {
      return { flag: "🌍", name: "Europe", isIndia: false };
    }
    if (currencyCode === "AUD") {
      return { flag: "🌍", name: "Australia", isIndia: false };
    }
    if (currencyCode === "CAD") {
      return { flag: "🌍", name: "Canada", isIndia: false };
    }
    return { flag: "🌍", name: "Worldwide Remote", isIndia: false };
  }

  function formatRelativeAge(postedIso, nowMs = Date.now()) {
    if (!postedIso) {
      return { ageHours: 24, ageLabel: "Active", isUltraFresh: false, isToday: false };
    }
    const ts = new Date(postedIso).getTime();
    if (isNaN(ts)) {
      return { ageHours: 24, ageLabel: "Active", isUltraFresh: false, isToday: false };
    }
    const diffMs = Math.max(0, nowMs - ts);
    const diffMins = Math.floor(diffMs / 60000);
    const ageHours = diffMs / 3600000;

    if (diffMins < 2) {
      return { ageHours, ageLabel: "🔥 Just now", isUltraFresh: true, isToday: true };
    }
    if (diffMins < 60) {
      return { ageHours, ageLabel: `🔥 ${diffMins}m ago`, isUltraFresh: true, isToday: true };
    }
    if (ageHours < 24) {
      const hrs = Math.floor(ageHours);
      return { ageHours, ageLabel: `🔥 ${hrs}h ago`, isUltraFresh: ageHours <= 6, isToday: true };
    }
    const days = Math.floor(ageHours / 24);
    if (days === 1) {
      return { ageHours, ageLabel: "✨ 1d ago", isUltraFresh: false, isToday: false };
    }
    return { ageHours, ageLabel: `${days}d ago`, isUltraFresh: false, isToday: false };
  }

  function formatBudget(minVal, maxVal, currencyCode = "USD", currencySign = "", projectType = "fixed") {
    const code = (currencyCode || "USD").toUpperCase();
    const sign = currencySign || CURRENCY_SIGNS[code] || (code + " ");
    const isHourly = String(projectType || "").toLowerCase().includes("hour");
    const suffix = isHourly ? "/hr" : "";

    const minNum = Number(minVal);
    const maxNum = Number(maxVal);
    const hasMin = !isNaN(minNum) && minNum > 0;
    const hasMax = !isNaN(maxNum) && maxNum > 0;

    let display = "Open Budget";
    let estUsd = 0;
    const rate = CURRENCY_TO_USD[code] || 1;

    if (hasMin && hasMax && minNum !== maxNum) {
      display = `${sign}${Math.round(minNum).toLocaleString()} - ${sign}${Math.round(maxNum).toLocaleString()}${suffix}`;
      estUsd = ((minNum + maxNum) / 2) * rate * (isHourly ? 20 : 1);
    } else if (hasMax) {
      display = `${sign}${Math.round(maxNum).toLocaleString()}${suffix}`;
      estUsd = maxNum * rate * (isHourly ? 20 : 1);
    } else if (hasMin) {
      display = `${sign}${Math.round(minNum).toLocaleString()}+${suffix}`;
      estUsd = minNum * rate * (isHourly ? 20 : 1);
    }

    return {
      budgetDisplay: display,
      budgetUsdEstimate: Math.round(estUsd),
      paymentType: isHourly ? "hourly" : "fixed"
    };
  }

  function extractBalancedJson(source, startIndex) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    let started = false;

    for (let i = startIndex; i < source.length; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth++;
        started = true;
      } else if (ch === "}") {
        depth--;
        if (started && depth === 0) {
          return source.slice(startIndex, i + 1);
        }
      }
    }
    return null;
  }

  async function safeFetchJson(url, timeoutMs = 6000) {
    try {
      const res = await fetch(url, {
        headers: {
          "Accept": "application/json",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  async function safeFetchText(url, timeoutMs = 6500) {
    try {
      const res = await fetch(url, {
        headers: {
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!res.ok) return null;
      return await res.text();
    } catch (_) {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Live Source Crawler #1: Freelancer.com Active Projects API
  //    Guarantees ONLY status=active & frontend_project_status=open projects!
  // ---------------------------------------------------------------------------
  async function crawlFreelancerCom(customQuery = "", maxPerBucket = 30) {
    const base = "https://www.freelancer.com/api/projects/0.1/projects/active/";
    const common = "full_description=true&job_details=true&user_details=true&user_country_details=true&languages[]=en&project_statuses[]=active&sort_field=time_submitted";

    const endpoints = [];

    if (customQuery && customQuery.trim().length > 1) {
      endpoints.push({
        hint: "custom",
        url: `${base}?query=${encodeURIComponent(customQuery.trim())}&limit=${maxPerBucket}&${common}`
      });
    }

    // Bucket 1: Mobile App Development (Android, iOS, Flutter, React Native, Kotlin, Bug Fixes)
    const mobileJobsParams = FREELANCER_SKILL_BUCKETS.mobile_app.map(id => `jobs[]=${id}`).join("&");
    endpoints.push({
      hint: "mobile_app",
      url: `${base}?${mobileJobsParams}&limit=45&${common}`
    });

    // Bucket 2: Excel / Google Sheets / VBA / Macros Improvements
    endpoints.push({
      hint: "excel_sheets",
      url: `${base}?query=${encodeURIComponent("excel")}&limit=30&${common}`
    });

    // Bucket 3: AI-Buildable Projects (AI Apps, Chatbots, Automation, Scripts, APIs)
    const aiJobsParams = FREELANCER_SKILL_BUCKETS.ai_buildable.map(id => `jobs[]=${id}`).join("&");
    endpoints.push({
      hint: "ai_buildable",
      url: `${base}?${aiJobsParams}&limit=35&${common}`
    });

    const settled = await Promise.allSettled(
      endpoints.map(async ep => {
        const data = await safeFetchJson(ep.url, 6000);
        if (!data || data.status !== "success" || !data.result) return [];
        const projects = Array.isArray(data.result.projects) ? data.result.projects : [];
        const users = data.result.users || {};

        return projects
          .filter(p => {
            if (!p || !p.title || !p.seo_url) return false;
            // STRICT ACTIVE-ONLY GUARD: Reject completed/closed/deleted/private/direct-hire
            if (p.deleted === true || p.nonpublic === true || p.hireme === true) return false;
            const st = String(p.status || "").toLowerCase();
            const fst = String(p.frontend_project_status || "").toLowerCase();
            if (st && st !== "active") return false;
            if (fst && fst !== "open" && fst !== "active") return false;
            return true;
          })
          .map(p => {
            const owner = users[String(p.owner_id)] || {};
            const ownerCountry = owner.location?.country?.name || p.location?.country?.name || p.currency?.country || "";
            const currencyCode = p.currency?.code || "USD";
            const currencySign = p.currency?.sign || "";
            const submittedSec = p.time_submitted || p.submitdate || p.time_updated;
            const postedAt = submittedSec ? new Date(Number(submittedSec) * 1000).toISOString() : new Date().toISOString();
            const skills = (p.jobs || []).map(j => j?.name).filter(Boolean);
            const desc = stripHtml(p.description || p.preview_description || "");
            const cleanSeo = String(p.seo_url).replace(/^\/+/, "");

            return {
              id: `flc-${p.id}`,
              title: stripHtml(p.title),
              description: desc,
              url: `https://www.freelancer.com/projects/${cleanSeo}`,
              source: "Freelancer.com",
              sourceId: "freelancer_com",
              status: "open",
              isOpenVerified: true,
              hintNiche: ep.hint,
              skills,
              budgetMin: p.budget?.minimum ?? null,
              budgetMax: p.budget?.maximum ?? null,
              currencyCode,
              currencySign,
              projectType: p.type === "hourly" ? "hourly" : "fixed",
              bidCount: typeof p.bid_stats?.bid_count === "number" ? p.bid_stats.bid_count : null,
              bidAvg: typeof p.bid_stats?.bid_avg === "number" ? Math.round(p.bid_stats.bid_avg) : null,
              clientName: owner.public_name || owner.username || "Verified Client",
              countryRaw: ownerCountry,
              isUrgent: Boolean(p.urgent || p.upgrades?.urgent),
              isFeatured: Boolean(p.featured || p.upgrades?.featured),
              postedAt
            };
          });
      })
    );

    const results = [];
    for (const item of settled) {
      if (item.status === "fulfilled" && Array.isArray(item.value)) {
        results.push(...item.value);
      }
    }
    return results;
  }

  // ---------------------------------------------------------------------------
  // 5. Live Source Crawler #2: PeoplePerHour Live Open Projects
  //    Reads ONLY freelanceJobs.main.data (strictly excludes completed/expired!)
  // ---------------------------------------------------------------------------
  async function crawlPeoplePerHour(customQuery = "") {
    const pages = [
      { hint: "mobile_app", url: "https://www.peopleperhour.com/freelance-mobile-app-development-jobs?sort=latest" },
      { hint: "mobile_app", url: "https://www.peopleperhour.com/freelance-android-development-jobs?sort=latest" },
      { hint: "ai_buildable", url: "https://www.peopleperhour.com/freelance-artificial-intelligence-jobs?sort=latest" },
      { hint: "excel_sheets", url: "https://www.peopleperhour.com/freelance-excel-jobs?sort=latest" }
    ];

    if (customQuery && customQuery.trim().length > 1) {
      pages.push({
        hint: "custom",
        url: `https://www.peopleperhour.com/freelance-jobs?q=${encodeURIComponent(customQuery.trim())}&sort=latest`
      });
    }

    const nowMs = Date.now();
    const settled = await Promise.allSettled(
      pages.map(async pg => {
        const html = await safeFetchText(pg.url, 9500);
        if (!html) return [];

        const marker = "window.PPHReact.initialState=";
        const idx = html.indexOf(marker);
        if (idx === -1) return [];

        const jsonStr = extractBalancedJson(html, idx + marker.length);
        if (!jsonStr) return [];

        let state;
        try {
          state = JSON.parse(jsonStr);
        } catch (_) {
          return [];
        }

        const mainRefs = state?.freelanceJobs?.main?.data || [];
        const projectsMap = state?.entities?.projects || {};
        const out = [];

        for (const ref of mainRefs) {
          const raw = projectsMap[String(ref.id)];
          const attr = raw?.attributes;
          if (!attr || !attr.title || !attr.url) continue;

          // STRICT ACTIVE-ONLY GUARD: Reject closed, completed, expired, or moderated
          if (attr.open === false) continue;
          if (attr.item_state && String(attr.item_state).toLowerCase() !== "open") continue;
          if (attr.completed_dt) continue;
          if (attr.underModeration === true) continue;

          if (attr.expiry_dt) {
            const expMs = new Date(String(attr.expiry_dt).replace(" ", "T") + "Z").getTime();
            if (!isNaN(expMs) && expMs < nowMs) continue;
          }

          const postedIso = attr.posted_dt
            ? new Date(String(attr.posted_dt).replace(" ", "T") + "Z").toISOString()
            : new Date().toISOString();

          const skills = [];
          if (attr.sub_category?.subcate_name) skills.push(attr.sub_category.subcate_name);
          if (attr.category?.cate_name) skills.push(attr.category.cate_name);

          out.push({
            id: `pph-${attr.proj_id || ref.id}`,
            title: stripHtml(attr.title),
            description: stripHtml(attr.proj_desc || ""),
            url: attr.url.startsWith("http") ? attr.url : `https://www.peopleperhour.com${attr.url}`,
            source: "PeoplePerHour",
            sourceId: "peopleperhour",
            status: "open",
            isOpenVerified: true,
            hintNiche: pg.hint,
            skills,
            budgetMin: attr.budget ?? null,
            budgetMax: attr.set_budget_higher || attr.budget || null,
            currencyCode: attr.currency || "GBP",
            currencySign: CURRENCY_SIGNS[attr.currency] || "",
            projectType: String(attr.project_type || "").toLowerCase().includes("hour") ? "hourly" : "fixed",
            bidCount: typeof attr.proposalCount === "number" ? attr.proposalCount : null,
            bidAvg: null,
            clientName: attr.client?.shortName || attr.client?.public_name || "PPH Client",
            countryRaw: attr.client?.country || "",
            isUrgent: Boolean(attr.isUrgent || attr.etiquettes?.urgent),
            isFeatured: Boolean(attr.isFeatured || attr.etiquettes?.featured),
            postedAt: postedIso,
            expiresAt: attr.expiry_dt || null
          });
        }

        return out;
      })
    );

    const results = [];
    for (const item of settled) {
      if (item.status === "fulfilled" && Array.isArray(item.value)) {
        results.push(...item.value);
      }
    }
    return results;
  }

  // ---------------------------------------------------------------------------
  // 6. Live Source Crawler #3: Twine Open Client Briefs
  // ---------------------------------------------------------------------------
  async function crawlTwine() {
    const pages = [
      { hint: "mobile_app", url: "https://www.twine.net/jobs/app-developer" },
      { hint: "ai_buildable", url: "https://www.twine.net/jobs/developer" },
      { hint: "ai_buildable", url: "https://www.twine.net/jobs/web-developer" }
    ];

    const nowMs = Date.now();
    const settled = await Promise.allSettled(
      pages.map(async pg => {
        const html = await safeFetchText(pg.url, 9000);
        if (!html) return [];

        const articleRegex = /<article[^>]*data-job-id="(\d+)"[^>]*>([\s\S]*?)<\/article>/gi;
        const out = [];
        let match;

        while ((match = articleRegex.exec(html)) !== null) {
          const jobId = match[1];
          const body = match[2];

          const hrefMatch = body.match(/href="(\/projects\/[^"]+)"/i);
          if (!hrefMatch) continue;
          const fullUrl = `https://www.twine.net${hrefMatch[1]}`;

          // Extract clean text chunks from tags inside the article
          const chunks = [];
          const chunkRe = />([^<]{2,220})</g;
          let cm;
          while ((cm = chunkRe.exec(body)) !== null) {
            const t = decodeHtmlEntities(cm[1]);
            if (t) chunks.push(t);
          }

          const joined = chunks.join(" | ");
          if (CLOSED_STATUS_REGEX.test(joined)) continue;

          // Estimate posted date from "Posted today", "Posted yesterday", "Posted X days ago"
          let postedAt = new Date(nowMs - 3600000 * 12).toISOString();
          const postedChunk = chunks.find(c => /^posted\b/i.test(c)) || "";
          if (/today|hour|min|just now/i.test(postedChunk)) {
            postedAt = new Date(nowMs - 3600000 * 3).toISOString();
          } else if (/yesterday/i.test(postedChunk)) {
            postedAt = new Date(nowMs - 86400000).toISOString();
          } else {
            const daysM = postedChunk.match(/(\d+)\s*day/i);
            if (daysM) {
              const d = parseInt(daysM[1], 10);
              if (d > 14) continue; // Too old
              postedAt = new Date(nowMs - d * 86400000).toISOString();
            } else if (/month|year/i.test(postedChunk)) {
              continue; // Stale
            }
          }

          // Title is usually inside <h2> or <h3> or the longest meaningful non-badge chunk
          const hMatch = body.match(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/i);
          let title = hMatch ? stripHtml(hMatch[1]) : "";
          const ignore = /^(easy apply|apply quickly|posted|popular|pro and premium|pro members|all members|basic members|remote|work from anywhere|private client|recently active|open to offers|on twine|twine)/i;
          if (!title || title.length < 6 || ignore.test(title)) {
            title = chunks.find(c => c.length >= 10 && !ignore.test(c)) || "";
          }
          if (!title) {
            const slugPart = hrefMatch[1].replace(/^\/projects\/[a-z0-9]+-/i, "").replace(/-job$/i, "");
            title = slugPart.replace(/-/g, " ").replace(/\b\w/g, ch => ch.toUpperCase()).trim();
          }
          if (!title) continue;

          // Extract budget if present (e.g. "$500 - $1,000" or "$50/hr")
          let budgetMin = null;
          let budgetMax = null;
          let currencyCode = "USD";
          let projectType = "fixed";
          const budgetChunk = chunks.find(c => /[\$£€]\s*\d/.test(c)) || "";
          if (budgetChunk) {
            if (budgetChunk.includes("£")) currencyCode = "GBP";
            else if (budgetChunk.includes("€")) currencyCode = "EUR";
            if (/\/hr|hour/i.test(budgetChunk)) projectType = "hourly";
            const nums = budgetChunk.replace(/,/g, "").match(/\d+/g);
            if (nums && nums.length >= 2) {
              budgetMin = Number(nums[0]);
              budgetMax = Number(nums[1]);
            } else if (nums && nums.length === 1) {
              budgetMin = Number(nums[0]);
              budgetMax = Number(nums[0]);
            }
          }

          const isRemote = chunks.some(c => /remote|anywhere/i.test(c));
          const locChunk = chunks.find(c => /\b(US|UK|USA|London|New York|Remote|Worldwide)\b/i.test(c)) || (isRemote ? "Worldwide Remote" : "Remote");

          out.push({
            id: `twine-${jobId}`,
            title,
            description: chunks.filter(c => c !== title && c.length > 3).slice(0, 6).join(" • "),
            url: fullUrl,
            source: "Twine",
            sourceId: "twine",
            status: "open",
            isOpenVerified: true,
            hintNiche: pg.hint,
            skills: pg.hint === "mobile_app" ? ["Mobile App", "Remote Client"] : ["Development", "Remote Client"],
            budgetMin,
            budgetMax,
            currencyCode,
            currencySign: CURRENCY_SIGNS[currencyCode] || "$",
            projectType,
            bidCount: null,
            bidAvg: null,
            clientName: "Twine Client",
            countryRaw: locChunk,
            isUrgent: /urgent|popular/i.test(joined),
            isFeatured: false,
            postedAt
          });
        }

        return out;
      })
    );

    const results = [];
    for (const item of settled) {
      if (item.status === "fulfilled" && Array.isArray(item.value)) {
        results.push(...item.value);
      }
    }
    return results;
  }

  // ---------------------------------------------------------------------------
  // 7. Live Source Crawler #4: Remote Contract & Freelance APIs
  //    (Remotive Contracts + Jobicy Contracts + RemoteOK Freelance/Contract)
  // ---------------------------------------------------------------------------
  async function crawlRemoteContractApis() {
    const out = [];

    const [remotiveRes, jobicyRes, remoteOkRes] = await Promise.allSettled([
      safeFetchJson("https://remotive.com/api/remote-jobs?limit=80", 8500),
      safeFetchJson("https://jobicy.com/api/v2/remote-jobs?count=50", 8500),
      safeFetchJson("https://remoteok.com/api", 8500)
    ]);

    const CONTRACT_SIGNAL = /\b(freelance|contract|contractor|hourly|part[- ]time|gig|project[- ]based|consultant)\b/i;

    // 4a. Remotive (only freelance / contract)
    if (remotiveRes.status === "fulfilled" && remotiveRes.value?.jobs) {
      for (const j of remotiveRes.value.jobs) {
        if (!j?.title || !j?.url) continue;
        const typeStr = String(j.job_type || "").toLowerCase();
        const combined = `${j.title} ${typeStr} ${(j.tags || []).join(" ")}`;
        if (!typeStr.includes("freelance") && !typeStr.includes("contract") && !CONTRACT_SIGNAL.test(combined)) {
          continue;
        }
        out.push({
          id: `rem-fl-${j.id}`,
          title: stripHtml(j.title),
          description: stripHtml(j.description || "").slice(0, 350),
          url: j.url,
          source: "Remotive Contract",
          sourceId: "remotive",
          status: "open",
          isOpenVerified: true,
          hintNiche: "auto",
          skills: (j.tags || []).slice(0, 6),
          budgetMin: null,
          budgetMax: null,
          budgetRawText: j.salary || null,
          currencyCode: "USD",
          currencySign: "$",
          projectType: "contract",
          bidCount: null,
          bidAvg: null,
          clientName: j.company_name || "Remote Client",
          countryRaw: j.candidate_required_location || "Worldwide Remote",
          isUrgent: false,
          isFeatured: false,
          postedAt: j.publication_date || new Date().toISOString()
        });
      }
    }

    // 4b. Jobicy (only contract / freelance)
    if (jobicyRes.status === "fulfilled" && jobicyRes.value?.jobs) {
      for (const j of jobicyRes.value.jobs) {
        if (!j?.jobTitle || !j?.url) continue;
        const jobTypes = (j.jobType || []).join(" ").toLowerCase();
        if (!CONTRACT_SIGNAL.test(jobTypes) && !CONTRACT_SIGNAL.test(j.jobTitle)) continue;

        out.push({
          id: `jobicy-fl-${j.id}`,
          title: stripHtml(j.jobTitle),
          description: stripHtml(j.jobExcerpt || j.jobDescription || "").slice(0, 350),
          url: j.url,
          source: "Jobicy Contract",
          sourceId: "jobicy",
          status: "open",
          isOpenVerified: true,
          hintNiche: "auto",
          skills: [...(j.jobType || []), ...(j.jobIndustry || [])].slice(0, 5),
          budgetMin: j.salaryMin || null,
          budgetMax: j.salaryMax || null,
          currencyCode: j.salaryCurrency || "USD",
          currencySign: CURRENCY_SIGNS[j.salaryCurrency] || "$",
          projectType: "contract",
          bidCount: null,
          bidAvg: null,
          clientName: j.companyName || "Global Client",
          countryRaw: j.jobGeo || "Worldwide Remote",
          isUrgent: false,
          isFeatured: false,
          postedAt: j.pubDate || new Date().toISOString()
        });
      }
    }

    // 4c. RemoteOK (only contract / freelance / gig)
    if (remoteOkRes.status === "fulfilled" && Array.isArray(remoteOkRes.value)) {
      for (const j of remoteOkRes.value.slice(1, 100)) {
        if (!j || !j.position || !j.url) continue;
        const tagStr = (j.tags || []).join(" ");
        if (!CONTRACT_SIGNAL.test(`${j.position} ${tagStr}`)) continue;

        out.push({
          id: `rok-fl-${j.id}`,
          title: stripHtml(j.position),
          description: stripHtml(j.description || "").slice(0, 350),
          url: j.url,
          source: "RemoteOK Gig",
          sourceId: "remoteok",
          status: "open",
          isOpenVerified: true,
          hintNiche: "auto",
          skills: (j.tags || []).slice(0, 6),
          budgetMin: j.salary_min || null,
          budgetMax: j.salary_max || null,
          currencyCode: "USD",
          currencySign: "$",
          projectType: "contract",
          bidCount: null,
          bidAvg: null,
          clientName: j.company || "Remote Team",
          countryRaw: j.location || "Worldwide Remote",
          isUrgent: false,
          isFeatured: false,
          postedAt: j.date || new Date().toISOString()
        });
      }
    }

    return out;
  }

  // ---------------------------------------------------------------------------
  // 8. Live Source Crawler #5: GitHub Open Paid Bounties (Real Open Issues)
  // ---------------------------------------------------------------------------
  async function crawlGitHubOpenBounties() {
    const q = encodeURIComponent("label:bounty is:issue is:open");
    const data = await safeFetchJson(
      `https://api.github.com/search/issues?q=${q}&sort=created&order=desc&per_page=15`,
      5500
    );
    if (!data || !Array.isArray(data.items)) return [];

    return data.items
      .filter(it => it && it.state === "open" && !it.closed_at && it.html_url && !it.pull_request)
      .map(it => {
        const labels = (it.labels || []).map(l => l?.name).filter(Boolean);
        const bodyText = stripHtml(it.body || "").slice(0, 320);
        // Detect dollar bounty amount in title/labels/body e.g. "$500"
        const amountMatch = `${it.title} ${labels.join(" ")} ${bodyText}`.match(/\$\s?(\d{2,5}(?:,\d{3})?)/);
        const bountyAmt = amountMatch ? Number(amountMatch[1].replace(/,/g, "")) : null;
        const repoName = (it.repository_url || "").split("/repos/")[1] || "GitHub OSS";

        return {
          id: `ghb-${it.id}`,
          title: stripHtml(it.title),
          description: bodyText || `Open paid bounty issue on ${repoName}`,
          url: it.html_url,
          source: "GitHub Bounty",
          sourceId: "github_bounty",
          status: "open",
          isOpenVerified: true,
          hintNiche: "bug_fix",
          skills: ["Open Bounty", ...labels.slice(0, 4)],
          budgetMin: bountyAmt,
          budgetMax: bountyAmt,
          currencyCode: "USD",
          currencySign: "$",
          projectType: "fixed",
          bidCount: typeof it.comments === "number" ? it.comments : 0,
          bidAvg: null,
          clientName: repoName,
          countryRaw: "Worldwide Remote",
          isUrgent: false,
          isFeatured: false,
          postedAt: it.created_at || it.updated_at || new Date().toISOString()
        };
      });
  }

  // ---------------------------------------------------------------------------
  // 9. Classifier, Freshness & Active-Only Verification Gate, and Scoring
  // ---------------------------------------------------------------------------
  function classifyAndEvaluateProject(raw, options = {}) {
    const nowMs = options.nowMs || Date.now();
    const maxAgeDays = options.maxAgeDays || 14;
    const customQuery = (options.query || "").trim().toLowerCase();

    if (!raw || !raw.title || !raw.url) return null;

    const title = String(raw.title).trim();
    const desc = String(raw.description || "").trim();
    const skillsText = (raw.skills || []).join(" ");
    const combined = `${title} ${desc} ${skillsText}`;
    const titleAndSkills = `${title} ${skillsText}`;

    // 1. STRICT ACTIVE / NOT COMPLETED CHECK
    if (raw.status && String(raw.status).toLowerCase() !== "open" && String(raw.status).toLowerCase() !== "active") {
      return null;
    }
    if (CLOSED_STATUS_REGEX.test(title)) {
      return null;
    }
    if (raw.expiresAt) {
      const expTs = new Date(String(raw.expiresAt).replace(" ", "T")).getTime();
      if (!isNaN(expTs) && expTs < nowMs) return null;
    }

    // 2. STRICT RECENCY CHECK (Drop old/stale projects!)
    const ageInfo = formatRelativeAge(raw.postedAt, nowMs);
    if (ageInfo.ageHours > maxAgeDays * 24) {
      return null;
    }

    // 3. STRICT ANTI-JUNK CHECK (Evaluate title & URL FIRST — never let an incidental skill tag bypass junk filter!)
    const titleIsCoreTarget = /\b(android|flutter|react native|ios app|mobile app|kotlin|swift|excel|vba|macro|google sheets?|spreadsheet|power query|pivot table|chatbot|openai|llm|chrome extension|scraper|automation)\b/i.test(title);
    if (!titleIsCoreTarget) {
      if (JUNK_URL_SLUG_REGEX.test(raw.url) || JUNK_NON_DEV_REGEX.test(title) || JUNK_NON_DEV_REGEX.test(raw.url)) {
        return null;
      }
    }

    const titleAndDesc = `${title} ${desc}`;
    const hasMobileSkill = (raw.skills || []).some(s =>
      /^(android|android app development|android sdk|mobile app development|mobile development|flutter|react native|ios development|iphone|kotlin|ai mobile app development)$/i.test(String(s || "").trim())
    );
    const hasExcelSpecificSkill = (raw.skills || []).some(s =>
      /^(excel vba|excel macros|google sheets)$/i.test(String(s || "").trim())
    );

    const hasMobileMatch = MOBILE_APP_REGEX.test(titleAndDesc) || (hasMobileSkill && /\b(app|mobile|android|ios|flutter|kotlin|swift|apk|play store|screen|pos|phone)\b/i.test(titleAndDesc));
    const hasExcelMatch = EXCEL_SHEETS_REGEX.test(title) || (hasExcelSpecificSkill && EXCEL_SHEETS_REGEX.test(desc));
    const hasAiMatch = AI_BUILDABLE_REGEX.test(titleAndSkills) ||
      (/\b(ai\b|openai|chatgpt|llm|chatbot|automation|scraper|chrome extension|web app|react|next\.js|python|api integration|saas|supabase|lovable)\b/i.test(desc) && !JUNK_URL_SLUG_REGEX.test(raw.url));
    const hasBugFixMatch = BUG_FIX_CHANGE_REGEX.test(titleAndDesc);

    // 4. Determine Niches (can belong to multiple relevant niches!)
    const niches = [];
    if (hasMobileMatch) niches.push("mobile_app");
    if (hasExcelMatch) niches.push("excel_sheets");
    if (hasBugFixMatch && (hasMobileMatch || hasExcelMatch || hasAiMatch || /\b(app|mobile|android|ios|flutter|website|web|script|excel|sheet|plugin|extension|api|code|software)\b/i.test(combined))) {
      niches.push("bug_fix");
    }
    if (hasAiMatch) niches.push("ai_buildable");

    // If user typed a custom search query and item matches custom query directly, include it!
    let matchesCustomQuery = true;
    if (customQuery) {
      const tokens = customQuery.split(/\s+/).filter(t => t.length > 1);
      matchesCustomQuery = tokens.some(t => combined.toLowerCase().includes(t));
      if (!matchesCustomQuery) return null;
      if (niches.length === 0) niches.push("ai_buildable");
    }

    // Must match at least ONE of the user's target freelance domains
    if (niches.length === 0) {
      return null;
    }

    // Determine Primary Niche (Priority: Mobile App > Excel/Sheets > Bug Fix > AI-Buildable)
    let primaryNiche = "ai_buildable";
    if (niches.includes("mobile_app")) {
      primaryNiche = "mobile_app";
    } else if (niches.includes("excel_sheets")) {
      primaryNiche = "excel_sheets";
    } else if (niches.includes("bug_fix")) {
      primaryNiche = "bug_fix";
    }

    // Determine "Can Build / Accelerate with AI" feasibility badge
    const aiBuildable =
      niches.includes("ai_buildable") ||
      niches.includes("excel_sheets") ||
      niches.includes("bug_fix") ||
      /\b(mvp|prototype|crud|dashboard|tracker|simple app|landing|ui|form|integration|automation|script|chatbot|api|flutter|kotlin|android)\b/i.test(combined);

    // Estimate Scope / Effort tag
    let effortTag = "📦 Project Build";
    if (/\b(quick fix|small task|bug ?fix|crash|tweak|resize|formula|macro|minor change|error|issue|single screen)\b/i.test(combined)) {
      effortTag = "⚡ Quick Fix / Task";
    } else if (/\b(improve|update|upgrade|modify|add feature|dashboard|tracker|automation|chatbot|extension|integration)\b/i.test(combined)) {
      effortTag = "🛠️ 1–5 Day Sprint";
    }

    // Budget formatting
    const budgetObj = raw.budgetRawText && !raw.budgetMin && !raw.budgetMax
      ? { budgetDisplay: raw.budgetRawText, budgetUsdEstimate: 200, paymentType: raw.projectType || "contract" }
      : formatBudget(raw.budgetMin, raw.budgetMax, raw.currencyCode, raw.currencySign, raw.projectType);

    // Country & Region
    const countryObj = formatCountryDisplay(raw.countryRaw, raw.currencyCode);
    const region = countryObj.isIndia ? "india" : "international";

    // Competition Indicator
    let competitionLevel = "unknown";
    let competitionLabel = "";
    if (typeof raw.bidCount === "number") {
      if (raw.bidCount <= 12) {
        competitionLevel = "low";
        competitionLabel = `🟢 ${raw.bidCount} bids (Low)`;
      } else if (raw.bidCount <= 30) {
        competitionLevel = "medium";
        competitionLabel = `🟡 ${raw.bidCount} bids`;
      } else {
        competitionLevel = "high";
        competitionLabel = `🔴 ${raw.bidCount} bids`;
      }
    }

    // Multi-Factor Relevance + Freshness + Opportunity Score (55 - 99)
    let score = 60;
    if (niches.includes("mobile_app")) score += 16; // Sumit's core strength (4+ yrs Android/Flutter/Mobile)
    if (/\b(android|kotlin|jetpack compose|flutter|mobile app)\b/i.test(combined)) score += 6;
    if (niches.includes("bug_fix")) score += 6;
    if (niches.includes("excel_sheets")) score += 10;
    if (aiBuildable) score += 6;
    if (ageInfo.isUltraFresh) score += 8;
    else if (ageInfo.isToday) score += 5;
    if (competitionLevel === "low") score += 6;
    if (region === "international" && budgetObj.budgetUsdEstimate >= 100) score += 4;
    if (raw.isUrgent) score += 3;

    const matchScore = Math.min(99, Math.max(55, score));

    return {
      id: raw.id,
      title,
      description: desc.length > 260 ? desc.slice(0, 257) + "..." : desc,
      fullDescription: desc,
      url: raw.url,
      source: raw.source,
      sourceId: raw.sourceId,
      status: "open",
      isOpenVerified: true,
      primaryNiche,
      niches,
      aiBuildable,
      effortTag,
      skills: (raw.skills || []).slice(0, 6),
      budgetDisplay: budgetObj.budgetDisplay,
      budgetUsdEstimate: budgetObj.budgetUsdEstimate,
      paymentType: budgetObj.paymentType,
      currencyCode: raw.currencyCode || "USD",
      bidCount: raw.bidCount,
      bidAvg: raw.bidAvg,
      competitionLevel,
      competitionLabel,
      clientName: raw.clientName || "Client",
      countryName: countryObj.name,
      countryFlag: countryObj.flag,
      region,
      isUrgent: Boolean(raw.isUrgent),
      isFeatured: Boolean(raw.isFeatured),
      postedAt: raw.postedAt,
      postedTimestamp: new Date(raw.postedAt).getTime() || nowMs,
      ageHours: ageInfo.ageHours,
      ageLabel: ageInfo.ageLabel,
      isUltraFresh: ageInfo.isUltraFresh,
      isToday: ageInfo.isToday,
      matchScore
    };
  }

  // ---------------------------------------------------------------------------
  // 10. Master Live Crawl Orchestrator (Supports Progressive Live Streaming!)
  // ---------------------------------------------------------------------------
  async function crawlAllLiveProjects(options = {}) {
    const query = (options.query || "").trim();
    const maxAgeDays = options.maxAgeDays || 14;
    const dismissedIds = new Set((options.dismissedIds || []).map(x => String(x).toLowerCase()));
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
    const nowMs = Date.now();

    const sourceBreakdown = {
      freelancer_com: 0,
      peopleperhour: 0,
      twine: 0,
      remote_contracts: 0,
      github_bounty: 0
    };

    const seenUrls = new Set();
    const seenTitles = new Set();
    const verified = [];
    let rawCount = 0;
    const completedSources = [];

    function ingestBatch(sourceLabel, rawBatch) {
      if (!Array.isArray(rawBatch)) return;
      rawCount += rawBatch.length;

      for (const raw of rawBatch) {
        if (!raw || !raw.url) continue;
        const normUrl = raw.url.toLowerCase().replace(/\/+$/, "");
        const normTitle = String(raw.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (seenUrls.has(normUrl) || (normTitle && seenTitles.has(normTitle))) continue;
        if (dismissedIds.has(String(raw.id).toLowerCase()) || dismissedIds.has(normUrl) || dismissedIds.has(normTitle)) {
          continue;
        }

        const evaluated = classifyAndEvaluateProject(raw, { query, maxAgeDays, nowMs });
        if (!evaluated) continue;

        seenUrls.add(normUrl);
        if (normTitle) seenTitles.add(normTitle);
        verified.push(evaluated);

        if (evaluated.sourceId === "freelancer_com") sourceBreakdown.freelancer_com++;
        else if (evaluated.sourceId === "peopleperhour") sourceBreakdown.peopleperhour++;
        else if (evaluated.sourceId === "twine") sourceBreakdown.twine++;
        else if (evaluated.sourceId === "github_bounty") sourceBreakdown.github_bounty++;
        else sourceBreakdown.remote_contracts++;
      }

      completedSources.push(sourceLabel);
      verified.sort((a, b) => b.postedTimestamp - a.postedTimestamp);

      if (onProgress) {
        onProgress({
          sourceJustFinished: sourceLabel,
          completedSources: [...completedSources],
          projects: [...verified],
          crawledAt: new Date(nowMs).toISOString(),
          rawCount,
          verifiedCount: verified.length,
          sourceBreakdown: { ...sourceBreakdown },
          nicheCounts: getNicheCounts(verified)
        });
      }
    }

    const tasks = [
      (async () => ingestBatch("Freelancer.com", await crawlFreelancerCom(query, 30)))(),
      (async () => ingestBatch("PeoplePerHour", await crawlPeoplePerHour(query)))(),
      (async () => ingestBatch("Twine", await crawlTwine()))(),
      (async () => ingestBatch("Remote Contracts", await crawlRemoteContractApis()))(),
      (async () => ingestBatch("GitHub Bounties", await crawlGitHubOpenBounties()))()
    ];

    await Promise.allSettled(tasks);

    return {
      projects: verified,
      crawledAt: new Date(nowMs).toISOString(),
      rawCount,
      verifiedCount: verified.length,
      sourceBreakdown,
      nicheCounts: getNicheCounts(verified)
    };
  }

  // ---------------------------------------------------------------------------
  // 11. Filtering, Sorting & Niche Counts
  // ---------------------------------------------------------------------------
  function getNicheCounts(projects) {
    const list = projects || [];
    return {
      all: list.length,
      mobile_app: list.filter(p => p.niches?.includes("mobile_app")).length,
      bug_fix: list.filter(p => p.niches?.includes("bug_fix")).length,
      ai_buildable: list.filter(p => p.niches?.includes("ai_buildable") || p.aiBuildable).length,
      excel_sheets: list.filter(p => p.niches?.includes("excel_sheets")).length
    };
  }

  function filterAndSortProjects(projects, filters = {}) {
    let list = Array.isArray(projects) ? [...projects] : [];

    // Niche filter
    const niche = filters.niche || "all";
    if (niche === "mobile_app") {
      list = list.filter(p => p.niches?.includes("mobile_app"));
    } else if (niche === "bug_fix") {
      list = list.filter(p => p.niches?.includes("bug_fix"));
    } else if (niche === "excel_sheets") {
      list = list.filter(p => p.niches?.includes("excel_sheets"));
    } else if (niche === "ai_buildable") {
      list = list.filter(p => p.niches?.includes("ai_buildable") || p.aiBuildable);
    }

    // Region filter (default 'all' = Worldwide including Out of India + India)
    const region = filters.region || "all";
    if (region === "international") {
      list = list.filter(p => p.region === "international");
    } else if (region === "india") {
      list = list.filter(p => p.region === "india");
    }

    // Quick toggle: Last 24h only
    if (filters.onlyLast24h) {
      list = list.filter(p => p.isToday || p.ageHours <= 24);
    }

    // Quick toggle: Low competition (< 15 bids)
    if (filters.onlyLowCompetition) {
      list = list.filter(p => p.bidCount === null || p.bidCount <= 15);
    }

    // Local keyword refinement
    const q = (filters.searchText || "").trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      list = list.filter(p => {
        const hay = `${p.title} ${p.description} ${(p.skills || []).join(" ")} ${p.countryName} ${p.source}`.toLowerCase();
        return tokens.every(t => hay.includes(t));
      });
    }

    // Sorting
    const sortBy = filters.sortBy || "latest";
    if (sortBy === "latest") {
      list.sort((a, b) => (b.postedTimestamp || 0) - (a.postedTimestamp || 0));
    } else if (sortBy === "low_bids") {
      list.sort((a, b) => {
        const ab = typeof a.bidCount === "number" ? a.bidCount : 999;
        const bb = typeof b.bidCount === "number" ? b.bidCount : 999;
        if (ab !== bb) return ab - bb;
        return (b.postedTimestamp || 0) - (a.postedTimestamp || 0);
      });
    } else if (sortBy === "budget") {
      list.sort((a, b) => (b.budgetUsdEstimate || 0) - (a.budgetUsdEstimate || 0));
    } else if (sortBy === "match") {
      list.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));
    }

    return list;
  }

  // ---------------------------------------------------------------------------
  // 12. 1-Click Marketplace Search URL Builder (Sorted by Latest / Open!)
  // ---------------------------------------------------------------------------
  function buildFreelancePortalUrl(portalId, niche = "all", customQuery = "") {
    let q = (customQuery || "").trim();
    if (!q) {
      if (niche === "mobile_app") q = "Android Flutter Mobile App Developer";
      else if (niche === "bug_fix") q = "Mobile App Bug Fix Changes";
      else if (niche === "excel_sheets") q = "Excel VBA Dashboard Improvement";
      else if (niche === "ai_buildable") q = "AI App Automation Chatbot Developer";
      else q = "Mobile App Android Flutter Excel AI";
    }
    const enc = encodeURIComponent(q);

    switch (portalId) {
      case "fl_freelancer":
        return `https://www.freelancer.com/jobs/?keyword=${enc}&sort=latest`;
      case "fl_upwork":
        return `https://www.upwork.com/nx/search/jobs/?q=${enc}&sort=recency`;
      case "fl_pph":
        if (niche === "excel_sheets") return "https://www.peopleperhour.com/freelance-excel-jobs?sort=latest";
        if (niche === "ai_buildable") return "https://www.peopleperhour.com/freelance-artificial-intelligence-jobs?sort=latest";
        return `https://www.peopleperhour.com/freelance-mobile-app-development-jobs?sort=latest`;
      case "fl_twine":
        return niche === "mobile_app" || niche === "bug_fix"
          ? "https://www.twine.net/jobs/app-developer"
          : "https://www.twine.net/jobs/developer";
      case "fl_truelancer":
        return `https://www.truelancer.com/freelance-jobs?q=${enc}`;
      case "fl_guru":
        return `https://www.guru.com/d/jobs/q/${encodeURIComponent(q.toLowerCase())}/`;
      case "fl_reddit_forhire":
        return `https://www.reddit.com/r/forhire/search/?q=flair%3AHiring+${enc}&restrict_sr=1&sort=new&t=week`;
      case "fl_contra":
        return `https://contra.com/discover/projects/?q=${enc}`;
      case "fl_workana":
        return `https://www.workana.com/jobs?category=it-programming&query=${enc}`;
      default:
        return `https://www.freelancer.com/jobs/?keyword=${enc}&sort=latest`;
    }
  }

  // ---------------------------------------------------------------------------
  // 13. Smart 1-Click Tailored Freelance Proposal / Pitch Generator
  // ---------------------------------------------------------------------------
  function generateProposalDraft(project, profile = {}) {
    const name = profile?.basicInfo?.fullName || "Sumit Singh";
    const yrs = profile?.workExperience?.yearsOfExperience || "4+";
    const github = profile?.basicInfo?.gitHub || "https://github.com/ssilu07";
    const portfolio = profile?.basicInfo?.portfolio || "https://play.google.com/store/apps/details?id=com.royal.edunotes";
    const linkedIn = profile?.basicInfo?.linkedIn || "https://www.linkedin.com/in/sumit-singh-208933229/";
    const title = project?.title || "your project";
    const clientGreeting = project?.clientName && !/verified client|pph client|twine client|remote client/i.test(project.clientName)
      ? `Hi ${project.clientName.split(" ")[0]},`
      : "Hi there,";

    let nichePitch = "";
    let approachPoints = [];

    if (project?.primaryNiche === "mobile_app") {
      nichePitch = `I saw your requirement for "${title}" and can help you build/update this cleanly and fast. I am a Senior Mobile App Developer (${yrs} years experience) specializing in Android (Kotlin, Jetpack Compose), Flutter, and cross-platform mobile apps with live production apps on Google Play (100k+ downloads).`;
      approachPoints = [
        "Review your exact app screens, codebase/requirements, and edge cases immediately",
        "Deliver clean, crash-free mobile code (Kotlin / Jetpack Compose / Flutter) with responsive UI",
        "Share regular APK/TestFlight builds so you can test progress at every milestone",
        "Handle bug fixes, API integration, performance tuning, and Play Store/App Store readiness"
      ];
    } else if (project?.primaryNiche === "excel_sheets") {
      nichePitch = `I noticed your project "${title}" and would love to help upgrade and automate your Excel / Google Sheets workflow. I specialize in turning messy or manual spreadsheets into fast, clean, error-free automated tools with dynamic formulas, VBA macros, Power Query, and clear dashboards.`;
      approachPoints = [
        "Audit your current spreadsheet structure and fix broken/slow formulas",
        "Automate repetitive tasks using clean Excel formulas, VBA/Macros, or Google Apps Script",
        "Deliver an easy-to-use, well-formatted workbook with clear instructions",
        "Fast turnaround with revisions included until everything works smoothly"
      ];
    } else if (project?.primaryNiche === "bug_fix") {
      nichePitch = `I just saw your post for "${title}" — I can jump in immediately to diagnose, fix the root cause, and deliver a clean, tested update without breaking existing functionality. I have ${yrs} years of software & mobile engineering experience debugging production apps, UI issues, APIs, and crashes.`;
      approachPoints = [
        "Reproduce and pinpoint the exact root cause quickly",
        "Implement a clean, minimal-risk fix and verify across devices/edge cases",
        "Provide a brief summary of what changed so your codebase stays maintainable",
        "Available to start right away for fast turnaround"
      ];
    } else {
      nichePitch = `I read your brief for "${title}" and can build a fast, reliable, production-ready solution for you. With ${yrs} years of software engineering & AI-assisted development experience (Mobile Apps, Python/JS automation, AI integrations, APIs & web tools), I deliver rapid MVPs and custom tools with clean architecture.`;
      approachPoints = [
        "Break down your exact workflow and deliver an early working prototype quickly",
        "Build clean, scalable code with reliable API/AI integrations and error handling",
        "Provide clear setup/usage documentation and full source code ownership",
        "Responsive communication across your timezone"
      ];
    }

    const linksLine = [
      portfolio ? `• Live App / Portfolio: ${portfolio}` : "",
      github ? `• GitHub: ${github}` : "",
      linkedIn ? `• LinkedIn: ${linkedIn}` : ""
    ].filter(Boolean).join("\n");

    return `${clientGreeting}

${nichePitch}

How I will handle this:
${approachPoints.map(pt => `• ${pt}`).join("\n")}

${linksLine ? linksLine + "\n\n" : ""}Could you share a quick note on your target timeline or any existing files/links? I am available to start immediately.

Best regards,
${name}`;
  }

  return {
    crawlAllLiveProjects,
    crawlFreelancerCom,
    crawlPeoplePerHour,
    crawlTwine,
    crawlRemoteContractApis,
    crawlGitHubOpenBounties,
    classifyAndEvaluateProject,
    filterAndSortProjects,
    getNicheCounts,
    buildFreelancePortalUrl,
    generateProposalDraft,
    FREELANCER_SKILL_BUCKETS
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = FreelanceCrawler;
}
