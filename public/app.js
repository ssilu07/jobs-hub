/**
 * Freelance & Job Command Center - Frontend SPA
 * Works identically on localhost (server.js) and Vercel production deployment.
 */
(() => {
  const DEFAULT_PROFILE = {
    basicInfo: {
      fullName: "Sumit Singh",
      email: "sumits7196@gmail.com",
      phone: "+91 8750257510",
      city: "Noida, India",
      linkedIn: "https://www.linkedin.com/in/sumit-singh-208933229/",
      gitHub: "https://github.com/ssilu07",
      portfolio: "https://play.google.com/store/apps/details?id=com.royal.edunotes"
    },
    workExperience: {
      currentRole: "Senior Software Engineer – Android & Mobile Developer",
      yearsOfExperience: "4+",
      skills: "Kotlin, Jetpack Compose, Android SDK, Flutter, React Native, Excel VBA, Python, AI Automation"
    }
  };

  const SEEDED_CONFIRMED_BIDS = [
    {
      id: "flc-40849905",
      title: "Compile Android App & Add Key",
      source: "Freelancer.com",
      url: "https://www.freelancer.com/projects/android-app-development/Compile-Android-App-Add-Key",
      amount: "INR 5500 (2d)",
      status: "Bid Sent",
      kind: "freelance",
      savedAt: "2026-12-04T10:25:00.000Z"
    },
    {
      id: "flc-40845219",
      title: "Resize POS App & Integrate Printer",
      source: "Freelancer.com",
      url: "https://www.freelancer.com/projects/android-app-development/Resize-POS-App-Integrate-Printer",
      amount: "INR 1200 (3d)",
      status: "Bid Sent",
      kind: "freelance",
      savedAt: "2026-12-02T19:02:00.000Z"
    },
    {
      id: "flc-40847135",
      title: "Publish My 2 Apps on Google Play",
      source: "Freelancer.com",
      url: "https://www.freelancer.com/projects/java/Publish-Apps-Google-Play",
      amount: "INR 4000 (4d)",
      status: "Bid Sent",
      kind: "freelance",
      savedAt: "2026-12-02T18:50:00.000Z"
    }
  ];

  // --- State (persisted in localStorage) ---
  let profile = loadJson("fhub_profile", DEFAULT_PROFILE);
  if (profile?.basicInfo && (!profile.basicInfo.linkedIn || String(profile.basicInfo.linkedIn).includes("sumit-singh-android"))) {
    profile.basicInfo.linkedIn = DEFAULT_PROFILE.basicInfo.linkedIn;
    saveJson("fhub_profile", profile);
  }
  let settings = loadJson("fhub_settings", { freelancerToken: "", geminiKey: "", freelancerUser: null });
  let projects = loadJson("fhub_projects", []);
  let lastCrawlAt = localStorage.getItem("fhub_last_crawl") || null;
  let sourceBreakdown = loadJson("fhub_sources", null);
  let hiddenIds = loadJson("fhub_hidden", []);
  let trackerItems = loadJson("fhub_tracker", []);
  let jobsList = [];

  if (!localStorage.getItem("fhub_seeded_bids_v1")) {
    SEEDED_CONFIRMED_BIDS.forEach(item => {
      if (!hiddenIds.includes(item.id)) hiddenIds.push(item.id);
      if (!hiddenIds.includes(normalizeProjectUrl(item.url))) hiddenIds.push(normalizeProjectUrl(item.url));
      if (!trackerItems.some(t => t.id === item.id)) trackerItems.push(item);
    });
    saveJson("fhub_hidden", hiddenIds);
    saveJson("fhub_tracker", trackerItems);
    localStorage.setItem("fhub_seeded_bids_v1", "1");
  }

  let activeNiche = "all";
  let only24h = false;
  let onlyLowBids = false;
  let selectedProject = null;
  let activeJobCat = "india";
  let activeThreadId = null;
  let autoRefreshTimer = null;

  // --- DOM ---
  const $ = id => document.getElementById(id);
  const navTabs = document.querySelectorAll(".nav-tab");
  const viewPanels = document.querySelectorAll(".view-panel");
  const nicheBtns = document.querySelectorAll(".niche-btn");
  const jobCatBtns = document.querySelectorAll(".job-cat-btn");
  const toastBanner = $("toastBanner");
  const mobileBidDialog = $("mobileBidDialog");
  const mobileBidBody = $("mobileBidBody");
  const studioContent = $("studioContent");
  const studioEmpty = $("studioEmpty");
  const bidStudioPane = $("bidStudioPane");

  // --- Init ---
  document.addEventListener("DOMContentLoaded", () => {
    populateSettingsUI();
    updateApiStatusPill();
    updateAutofillBookmarklet();
    renderTracker();
    setupEventListeners();
    setupDialogFallback();

    if (projects.length > 0) {
      updateCrawlStatsUI(projects, sourceBreakdown, lastCrawlAt);
      renderProjects();
    }
    if (settings.freelancerToken) {
      syncFreelancerBids(true);
    }
    // Auto-crawl fresh projects on load if empty or older than 10 minutes
    const isStale = !lastCrawlAt || (Date.now() - new Date(lastCrawlAt).getTime() > 10 * 60 * 1000);
    if (projects.length === 0 || isStale) {
      crawlLiveProjects();
    }
  });

  function normalizeProjectUrl(url) {
    if (!url) return "";
    return String(url)
      .toLowerCase()
      .split("?")[0]
      .split("#")[0]
      .replace(/\/(details|proposals|files|payments)\/?$/i, "")
      .replace(/\/+$/, "");
  }

  function normalizeTitleKey(title) {
    return String(title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function isProjectExcluded(p) {
    if (!p) return true;
    const idKey = String(p.id || "").toLowerCase();
    const urlKey = normalizeProjectUrl(p.url);
    const titleKey = normalizeTitleKey(p.title);

    const hiddenSet = new Set(hiddenIds.map(x => String(x).toLowerCase()));
    if (hiddenSet.has(idKey) || (urlKey && hiddenSet.has(urlKey)) || (titleKey && hiddenSet.has(titleKey))) {
      return true;
    }

    return trackerItems.some(t => {
      if (t.kind === "job") return false;
      const tId = String(t.id || "").toLowerCase();
      const tUrl = normalizeProjectUrl(t.url);
      const tTitle = normalizeTitleKey(t.title);
      return (idKey && tId === idKey) || (urlKey && tUrl === urlKey) || (titleKey && tTitle === titleKey);
    });
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  let toastTimer = null;
  function showToast(msg, type = "info") {
    toastBanner.textContent = msg;
    toastBanner.className = `toast-banner ${type}`;
    toastBanner.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBanner.classList.add("hidden"), 3800);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  // --- Navigation ---
  function switchView(viewId) {
    navTabs.forEach(tab => {
      const sel = tab.getAttribute("data-view") === viewId;
      tab.classList.toggle("active", sel);
      tab.setAttribute("aria-selected", String(sel));
      tab.toggleAttribute("focusgroupstart", sel);
    });
    viewPanels.forEach(panel => {
      const sel = panel.id === viewId;
      panel.classList.toggle("active", sel);
      panel.hidden = !sel;
    });

    if (viewId === "view-jobs" && jobsList.length === 0) {
      loadJobs();
    } else if (viewId === "view-inbox" && settings.freelancerToken) {
      syncFreelancerInbox();
    }
  }

  function setupEventListeners() {
    navTabs.forEach(t => t.addEventListener("click", () => switchView(t.getAttribute("data-view"))));

    $("topCrawlBtn").addEventListener("click", () => {
      switchView("view-freelance");
      crawlLiveProjects($("flSearchInput").value.trim());
    });

    $("flSearchBtn").addEventListener("click", () => crawlLiveProjects($("flSearchInput").value.trim()));
    $("flSearchInput").addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); crawlLiveProjects($("flSearchInput").value.trim()); }
    });
    $("flSearchInput").addEventListener("input", () => renderProjects());

    $("flAutoRefreshCb").addEventListener("change", e => {
      clearInterval(autoRefreshTimer);
      if (e.target.checked) {
        autoRefreshTimer = setInterval(() => crawlLiveProjects($("flSearchInput").value.trim()), 5 * 60 * 1000);
        showToast("✓ Auto-refresh enabled: crawling fresh open projects every 5 minutes", "info");
      }
    });

    nicheBtns.forEach(btn => btn.addEventListener("click", () => {
      activeNiche = btn.getAttribute("data-niche") || "all";
      nicheBtns.forEach(b => {
        const sel = b === btn;
        b.classList.toggle("active", sel);
        b.setAttribute("aria-selected", String(sel));
        b.toggleAttribute("focusgroupstart", sel);
      });
      renderProjects();
    }));

    $("flRegionSelect").addEventListener("change", renderProjects);
    $("flSortSelect").addEventListener("change", renderProjects);

    $("flChip24h").addEventListener("click", () => {
      only24h = !only24h;
      $("flChip24h").classList.toggle("active", only24h);
      renderProjects();
    });

    $("flChipLowBids").addEventListener("click", () => {
      onlyLowBids = !onlyLowBids;
      $("flChipLowBids").classList.toggle("active", onlyLowBids);
      renderProjects();
    });

    $("flRestoreBtn").addEventListener("click", () => {
      const n = hiddenIds.length;
      hiddenIds = [];
      saveJson("fhub_hidden", []);
      updateHiddenBtn();
      renderProjects();
      showToast(`✓ Restored ${n} hidden project(s)`, "success");
    });

    // Bid Studio actions
    $("studioEnhanceBtn").addEventListener("click", enhanceStudioPitch);
    $("studioApiBidBtn").addEventListener("click", submitDirectFreelancerBid);
    $("studioCopyOpenBtn").addEventListener("click", async () => {
      if (!selectedProject) return;
      const proj = selectedProject;
      const pitch = $("studioPitchText").value;
      try { await navigator.clipboard.writeText(pitch); } catch (_) {}
      localStorage.setItem("fhub_last_pitch", pitch);
      updateAutofillBookmarklet();
      window.open(proj.url, "_blank", "noopener");

      if ($("studioAutoRemoveCb")?.checked) {
        markProjectAppliedAndRemove(proj, "Bid Sent");
        if (mobileBidDialog.open) mobileBidDialog.close();
        showToast("📋 Pitch copied, project opened & removed from active list!", "success");
      } else {
        showToast("📋 Pitch copied & project opened! Paste or click your Autofill Bookmarklet.", "success");
      }
    });
    $("studioMarkBidBtn").addEventListener("click", () => {
      if (!selectedProject) return;
      markProjectAppliedAndRemove(selectedProject, "Bid Sent");
      if (mobileBidDialog.open) mobileBidDialog.close();
      showToast("✅ Marked as Bid & removed from active list!", "success");
    });

    // Inbox & Smart Reply
    $("inboxRefreshBtn").addEventListener("click", syncFreelancerInbox);
    document.querySelectorAll(".reply-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-reply-mode");
        const lastMsg = $("clientMsgInput").value.trim();
        $("replyDraftInput").value = buildSmartChatReply(lastMsg, mode);
        showToast("✨ Smart reply drafted — review & send!", "info");
      });
    });
    $("copyReplyBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("replyDraftInput").value);
        showToast("📋 Reply copied to clipboard!", "success");
      } catch (_) {}
    });
    $("sendThreadReplyBtn").addEventListener("click", sendFreelancerThreadReply);

    // Jobs tab
    $("jobSearchBtn").addEventListener("click", loadJobs);
    $("jobRoleInput").addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); loadJobs(); }
    });
    jobCatBtns.forEach(btn => btn.addEventListener("click", () => {
      activeJobCat = btn.getAttribute("data-jcat") || "india";
      jobCatBtns.forEach(b => b.classList.toggle("active", b === btn));
      renderJobs();
    }));

    // Tracker
    $("syncFlBidsBtn")?.addEventListener("click", () => syncFreelancerBids(false));
    $("manualExcludeBtn")?.addEventListener("click", handleManualExclude);
    $("manualExcludeInput")?.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); handleManualExclude(); }
    });
    $("clearTrackerBtn").addEventListener("click", () => {
      if (trackerItems.length && confirm("Clear all tracked bids & applications?")) {
        trackerItems = [];
        saveJson("fhub_tracker", []);
        renderTracker();
        updateCrawlStatsUI(projects, sourceBreakdown, lastCrawlAt);
        renderProjects();
      }
    });

    // Settings & Profile
    $("testFlTokenBtn").addEventListener("click", verifyFreelancerToken);
    $("profileForm").addEventListener("submit", e => {
      e.preventDefault();
      profile = {
        basicInfo: {
          fullName: $("profName").value.trim(),
          email: $("profEmail").value.trim(),
          phone: $("profPhone").value.trim(),
          city: $("profCity").value.trim(),
          portfolio: $("profPortfolio").value.trim(),
          gitHub: $("profGithub").value.trim(),
          linkedIn: $("profLinkedin").value.trim()
        },
        workExperience: {
          currentRole: $("profRole").value.trim(),
          yearsOfExperience: $("profExp").value.trim(),
          skills: $("profSkills").value.trim()
        }
      };
      settings.freelancerToken = $("cfgFreelancerToken").value.trim();
      settings.geminiKey = $("cfgGeminiKey").value.trim();
      saveJson("fhub_profile", profile);
      saveJson("fhub_settings", settings);
      updateApiStatusPill();
      updateAutofillBookmarklet();
      showToast("💾 Profile, API keys & Autofill Bookmarklet saved!", "success");
    });

    $("copyProfileJsonBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(profile, null, 2));
        showToast("📋 Profile JSON copied!", "success");
      } catch (_) {}
    });
  }

  // --- Live Freelance Crawler ---
  async function crawlLiveProjects(query = "") {
    const topBtn = $("topCrawlBtn");
    topBtn.disabled = true;
    topBtn.textContent = "⏳ Crawling...";

    if (projects.length === 0) {
      $("flProjectsList").innerHTML = `<div class="empty-box">🕷️ Crawling Freelancer.com, PeoplePerHour, Twine, Remote Contracts &amp; GitHub Bounties...<br>Fetching ONLY currently open, latest projects worldwide.</div>`;
    }

    try {
      const excludeList = new Set(hiddenIds.map(x => String(x)));
      trackerItems.forEach(t => { if (t.id) excludeList.add(String(t.id)); });
      const qs = new URLSearchParams({
        query,
        maxAgeDays: "14",
        excludeIds: Array.from(excludeList).slice(0, 100).join(",")
      }).toString();
      const res = await fetch(`/api/crawl?${qs}`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Crawl failed");

      projects = data.projects || [];
      sourceBreakdown = data.sourceBreakdown || {};
      lastCrawlAt = data.crawledAt || new Date().toISOString();

      saveJson("fhub_projects", projects.slice(0, 150));
      saveJson("fhub_sources", sourceBreakdown);
      localStorage.setItem("fhub_last_crawl", lastCrawlAt);

      updateCrawlStatsUI(projects, sourceBreakdown, lastCrawlAt);
      renderProjects();
      showToast(`🕷️ Crawled ${projects.length} live open projects worldwide!`, "success");
    } catch (err) {
      showToast("Crawl error: " + err.message, "error");
    } finally {
      topBtn.disabled = false;
      topBtn.textContent = "🕷️ Crawl Live";
    }
  }

  function updateCrawlStatsUI(list, breakdown, ts) {
    const visible = list.filter(p => !isProjectExcluded(p));
    $("navBadgeFreelance").textContent = visible.length;
    $("cntAll").textContent = visible.length;
    $("cntMobile").textContent = visible.filter(p => p.niches?.includes("mobile_app")).length;
    $("cntBug").textContent = visible.filter(p => p.niches?.includes("bug_fix")).length;
    $("cntExcel").textContent = visible.filter(p => p.niches?.includes("excel_sheets")).length;
    $("cntAi").textContent = visible.filter(p => p.niches?.includes("ai_buildable") || p.aiBuildable).length;

    if (breakdown) {
      const pairs = [
        ["srcFlc", "freelancer_com", breakdown.freelancer_com || 0],
        ["srcPph", "peopleperhour", breakdown.peopleperhour || 0],
        ["srcTwine", "twine", breakdown.twine || 0],
        ["srcRemote", "remote_contracts", breakdown.remote_contracts || 0],
        ["srcGh", "github_bounty", breakdown.github_bounty || 0]
      ];
      pairs.forEach(([id, key, val]) => {
        if ($(id)) $(id).textContent = val;
        const chip = document.querySelector(`.src-chip[data-src="${key}"]`);
        chip?.classList.toggle("has-hits", val > 0);
      });
    }

    if (ts) {
      const t = new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      $("flLastCrawlLabel").textContent = `Updated ${t}`;
    }
    updateHiddenBtn();
  }

  function updateHiddenBtn() {
    $("flHiddenCnt").textContent = hiddenIds.length;
    $("flRestoreBtn").classList.toggle("hidden", hiddenIds.length === 0);
  }

  function getFilteredProjects() {
    const region = $("flRegionSelect").value;
    const sortBy = $("flSortSelect").value;
    const q = $("flSearchInput").value.trim().toLowerCase();

    let list = projects.filter(p => !isProjectExcluded(p));
    if (activeNiche === "mobile_app") list = list.filter(p => p.niches?.includes("mobile_app"));
    else if (activeNiche === "bug_fix") list = list.filter(p => p.niches?.includes("bug_fix"));
    else if (activeNiche === "excel_sheets") list = list.filter(p => p.niches?.includes("excel_sheets"));
    else if (activeNiche === "ai_buildable") list = list.filter(p => p.niches?.includes("ai_buildable") || p.aiBuildable);

    if (region === "international") list = list.filter(p => p.region === "international");
    else if (region === "india") list = list.filter(p => p.region === "india");

    if (only24h) list = list.filter(p => p.isToday || p.ageHours <= 24);
    if (onlyLowBids) list = list.filter(p => p.bidCount === null || p.bidCount <= 15);

    if (q) {
      const toks = q.split(/\s+/).filter(Boolean);
      list = list.filter(p => {
        const hay = `${p.title} ${p.description} ${(p.skills || []).join(" ")} ${p.countryName} ${p.source}`.toLowerCase();
        return toks.every(t => hay.includes(t));
      });
    }

    if (sortBy === "latest") list.sort((a, b) => (b.postedTimestamp || 0) - (a.postedTimestamp || 0));
    else if (sortBy === "low_bids") list.sort((a, b) => (a.bidCount ?? 999) - (b.bidCount ?? 999));
    else if (sortBy === "budget") list.sort((a, b) => (b.budgetUsdEstimate || 0) - (a.budgetUsdEstimate || 0));
    else if (sortBy === "match") list.sort((a, b) => (b.matchScore || 0) - (a.matchScore || 0));

    return list;
  }

  function renderProjects() {
    const list = getFilteredProjects();
    const container = $("flProjectsList");
    const stats = $("flFeedStats");

    if (projects.length > 0) {
      stats.classList.remove("hidden");
      const intl = list.filter(p => p.region === "international").length;
      const today = list.filter(p => p.isToday).length;
      stats.textContent = `🟢 Showing ${list.length} active open gigs (${intl} Out of India • ${today} posted today)`;
    } else {
      stats.classList.add("hidden");
    }

    container.innerHTML = "";
    if (list.length === 0) {
      container.innerHTML = `<div class="empty-box">No matching open freelance projects for these filters. Try switching to Worldwide or clicking "🕷️ Crawl Live".</div>`;
      return;
    }

    const nicheLabels = {
      mobile_app: "📱 Mobile App",
      bug_fix: "🐛 Bug Fix / Change",
      excel_sheets: "📊 Excel / Sheets",
      ai_buildable: "🤖 AI-Buildable"
    };

    const frag = document.createDocumentFragment();
    list.forEach(p => {
      const card = document.createElement("article");
      card.className = `project-card niche-${p.primaryNiche}${selectedProject?.id === p.id ? " selected" : ""}`;
      card.innerHTML = `
        <div class="card-top">
          <div class="card-title">${escapeHtml(p.title)}</div>
          <div class="card-top-right">
            <span class="badge badge-fresh">${escapeHtml(p.ageLabel || "Active")}</span>
            <span class="badge badge-open">🟢 Open</span>
          </div>
        </div>
        <div class="card-meta">
          <span class="badge badge-niche">${escapeHtml(nicheLabels[p.primaryNiche] || "💼 Freelance")}</span>
          ${p.aiBuildable ? `<span class="badge badge-ai">⚡ AI-Ready</span>` : ""}
          <span class="badge badge-source">${escapeHtml(p.source)}</span>
          <span>${escapeHtml(p.countryFlag || "🌍")} ${escapeHtml(p.countryName)}</span>
          <span class="badge badge-budget">💰 ${escapeHtml(p.budgetDisplay)}</span>
          ${p.competitionLabel ? `<span>${escapeHtml(p.competitionLabel)}</span>` : ""}
        </div>
        ${p.description ? `<p class="card-desc">${escapeHtml(p.description)}</p>` : ""}
        <div class="card-tags">
          ${(p.skills || []).slice(0, 5).map(s => `<span class="badge badge-skill">${escapeHtml(s)}</span>`).join("")}
        </div>
        <div class="card-footer">
          <button type="button" class="btn btn-secondary btn-xs btn-hide-card">✕ Hide</button>
          <button type="button" class="btn btn-success btn-xs btn-applied-card" title="Already applied/bid? Remove permanently & save to Tracker">✅ Applied</button>
          <button type="button" class="btn btn-amber btn-xs btn-open-studio">🚀 Inspect &amp; Bid</button>
        </div>
      `;

      card.querySelector(".btn-hide-card").addEventListener("click", e => {
        e.stopPropagation();
        hideProject(p);
      });

      card.querySelector(".btn-applied-card").addEventListener("click", e => {
        e.stopPropagation();
        markProjectAppliedAndRemove(p, "Bid Sent");
        showToast("✅ Marked as Applied & removed from list!", "success");
      });

      card.addEventListener("click", () => selectProjectInStudio(p));
      frag.appendChild(card);
    });

    container.appendChild(frag);

    // Auto-select first project on desktop if none selected yet
    if (!selectedProject && window.innerWidth > 960 && list.length > 0) {
      selectProjectInStudio(list[0], false);
    }
  }

  function hideProject(projectOrId) {
    const keys = typeof projectOrId === "object" && projectOrId !== null
      ? [projectOrId.id, normalizeProjectUrl(projectOrId.url), normalizeTitleKey(projectOrId.title)]
      : [projectOrId];
    keys.forEach(k => {
      if (k && !hiddenIds.includes(k)) hiddenIds.push(k);
    });
    saveJson("fhub_hidden", hiddenIds);
    if (selectedProject && isProjectExcluded(selectedProject)) {
      selectedProject = null;
      studioContent.classList.add("hidden");
      studioEmpty.classList.remove("hidden");
    }
    updateCrawlStatsUI(projects, sourceBreakdown, lastCrawlAt);
    renderProjects();
  }

  function markProjectAppliedAndRemove(project, status = "Bid Sent") {
    if (!project) return;
    addToTracker({
      id: project.id,
      title: project.title,
      source: project.source || "Freelancer.com",
      url: project.url,
      amount: $("studioBidAmount")?.value && selectedProject?.id === project.id
        ? `${project.currencyCode || "USD"} ${$("studioBidAmount").value}`
        : (project.budgetDisplay || ""),
      status,
      kind: "freelance"
    });
    hideProject(project);
  }

  function handleManualExclude() {
    const raw = ($("manualExcludeInput")?.value || "").trim();
    if (!raw) return showToast("Paste a project URL or ID first.", "info");

    const numMatch = raw.match(/(?:flc-)?(\d{6,12})/);
    const normUrl = raw.startsWith("http") ? normalizeProjectUrl(raw) : "";
    const id = numMatch ? `flc-${numMatch[1]}` : (normUrl || raw);
    const titleFromSlug = raw.includes("/projects/")
      ? decodeURIComponent(raw.split("/").filter(Boolean).pop() || "").replace(/-\d+$/, "").replace(/-/g, " ")
      : raw;

    markProjectAppliedAndRemove({
      id,
      title: titleFromSlug || id,
      source: raw.includes("peopleperhour") ? "PeoplePerHour" : "Freelancer.com",
      url: raw.startsWith("http") ? raw : `https://www.freelancer.com/projects/${numMatch ? numMatch[1] : raw}/details`,
      budgetDisplay: "Manual Sync"
    }, "Bid Sent");

    $("manualExcludeInput").value = "";
    showToast("✅ Marked as already bid & removed from active list!", "success");
  }

  async function syncFreelancerBids(silent = false) {
    if (!settings.freelancerToken) {
      if (!silent) showToast("Add Freelancer.com OAuth Token in ⚙️ Profile & Autofill to auto-sync past bids.", "info");
      return;
    }
    const btn = $("syncFlBidsBtn");
    if (btn && !silent) {
      btn.disabled = true;
      btn.textContent = "⏳ Syncing...";
    }
    try {
      const res = await fetch("/api/freelancer/bids", {
        headers: { "X-Freelancer-Token": settings.freelancerToken }
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Bid sync failed");

      let added = 0;
      (data.bids || []).forEach(b => {
        if (!hiddenIds.includes(b.id)) {
          added++;
          hiddenIds.push(b.id);
        }
        const normUrl = normalizeProjectUrl(b.url);
        if (normUrl && !hiddenIds.includes(normUrl)) hiddenIds.push(normUrl);
        if (!trackerItems.some(t => t.id === b.id)) {
          trackerItems.unshift({
            id: b.id,
            title: b.title,
            source: "Freelancer.com (Synced)",
            url: b.url,
            amount: b.amount ? `${b.amount} (${b.period || 5}d)` : "",
            status: b.awardStatus === "awarded" ? "Won" : "Bid Sent",
            kind: "freelance",
            savedAt: b.submittedAt
          });
        }
      });

      saveJson("fhub_hidden", hiddenIds);
      saveJson("fhub_tracker", trackerItems);
      renderTracker();
      updateCrawlStatsUI(projects, sourceBreakdown, lastCrawlAt);
      renderProjects();
      if (!silent || added > 0) {
        showToast(`🔄 Synced ${data.count} Freelancer bids (${added} newly excluded from feed)!`, "success");
      }
    } catch (err) {
      if (!silent) showToast("Sync error: " + err.message, "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "🔄 Sync Freelancer Bids";
      }
    }
  }

  // --- Direct Bid Studio ---
  async function selectProjectInStudio(project, openModalOnMobile = true) {
    selectedProject = project;
    document.querySelectorAll(".project-card").forEach(c => c.classList.remove("selected"));
    renderProjects();

    studioEmpty.classList.add("hidden");
    studioContent.classList.remove("hidden");

    $("studioBadges").innerHTML = `
      <span class="badge badge-open">🟢 Active Open</span>
      <span class="badge badge-source">${escapeHtml(project.source)}</span>
      <span class="badge badge-fresh">${escapeHtml(project.ageLabel)}</span>
      ${project.aiBuildable ? `<span class="badge badge-ai">⚡ AI-Ready</span>` : ""}
    `;
    $("studioTitle").textContent = project.title;
    $("studioMeta").innerHTML = `
      <span>${escapeHtml(project.countryFlag || "🌍")} ${escapeHtml(project.countryName)}</span>
      <span>&bull;</span>
      <span class="badge badge-budget">💰 ${escapeHtml(project.budgetDisplay)}</span>
      ${project.competitionLabel ? `<span>&bull; ${escapeHtml(project.competitionLabel)}</span>` : ""}
    `;
    $("studioDesc").textContent = project.fullDescription || project.description || "Open the client link for full brief.";
    $("studioSkills").innerHTML = (project.skills || []).map(s => `<span class="badge badge-skill">${escapeHtml(s)}</span>`).join("");

    // Suggest smart bid amount & delivery days
    $("studioCurrency").textContent = project.currencyCode || "USD";
    let suggested = "";
    if (typeof project.bidAvg === "number" && project.bidAvg > 0) suggested = Math.max(1, Math.round(project.bidAvg * 0.92));
    else if (project.budgetMin && project.budgetMax) suggested = Math.round((project.budgetMin + project.budgetMax) / 2);
    else if (project.budgetMin) suggested = Math.round(project.budgetMin);
    $("studioBidAmount").value = suggested;
    $("studioBidDays").value = project.primaryNiche === "bug_fix" ? 2 : (project.primaryNiche === "excel_sheets" ? 4 : 7);

    // Direct API button state
    const isFlc = project.sourceId === "freelancer_com";
    $("studioApiBidBtn").classList.toggle("hidden", !isFlc);
    $("studioApiHint").textContent = isFlc
      ? (settings.freelancerToken
          ? "✅ Freelancer.com API connected — click 'Submit Bid via Freelancer API' to place your bid directly."
          : "💡 Add your Freelancer.com OAuth Token in ⚙️ Profile & Autofill to bid directly from here without opening tabs!")
      : "Direct API bidding is supported for Freelancer.com. For this platform, click 'Copy Pitch & Open Page ↗'.";

    // Generate tailored pitch via /api/pitch
    $("studioPitchText").value = "Generating tailored pitch...";
    try {
      const res = await fetch("/api/pitch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project, profile })
      });
      const data = await res.json();
      $("studioPitchText").value = data.pitch || "";
    } catch (_) {
      $("studioPitchText").value = `Hi there,\n\nI saw your project "${project.title}" and can start immediately. Let's connect!\n\nBest,\n${profile.basicInfo?.fullName || "Sumit Singh"}`;
    }

    // On narrow / Antigravity side browser screens, present Bid Studio inside native modal <dialog>
    if (openModalOnMobile && window.innerWidth <= 960) {
      mobileBidBody.appendChild(studioContent);
      mobileBidDialog.showModal();
    } else if (studioContent.parentNode !== bidStudioPane) {
      bidStudioPane.appendChild(studioContent);
    }
  }

  async function enhanceStudioPitch() {
    if (!selectedProject) return;
    const btn = $("studioEnhanceBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Polishing...";
    try {
      const res = await fetch("/api/pitch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(settings.geminiKey ? { "X-Gemini-Key": settings.geminiKey } : {})
        },
        body: JSON.stringify({ project: selectedProject, profile })
      });
      const data = await res.json();
      if (data.pitch) {
        $("studioPitchText").value = data.pitch;
        showToast(data.enhancedByAi ? "✨ Pitch enhanced with Gemini AI!" : "✨ Pitch refreshed (add Gemini Key in Settings for AI rewrite)", "success");
      }
    } catch (err) {
      showToast("Could not enhance pitch: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ AI Polish Pitch";
    }
  }

  async function submitDirectFreelancerBid() {
    if (!selectedProject) return;
    if (!settings.freelancerToken) {
      showToast("Add your Freelancer.com OAuth Token in ⚙️ Profile & Autofill first!", "error");
      if (mobileBidDialog.open) mobileBidDialog.close();
      switchView("view-settings");
      return;
    }

    const amount = Number($("studioBidAmount").value);
    const period = Number($("studioBidDays").value) || 5;
    const description = $("studioPitchText").value.trim();

    if (!amount || amount <= 0 || !description) {
      showToast("Enter a valid Bid Amount and Proposal text first.", "error");
      return;
    }

    const btn = $("studioApiBidBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Placing Bid...";

    try {
      const res = await fetch("/api/freelancer/bid", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Freelancer-Token": settings.freelancerToken
        },
        body: JSON.stringify({
          projectId: selectedProject.id,
          bidderId: settings.freelancerUser?.id,
          amount,
          period,
          description
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Bid rejected");

      addToTracker({
        id: selectedProject.id,
        title: selectedProject.title,
        source: "Freelancer.com (API)",
        url: selectedProject.url,
        amount: `${selectedProject.currencyCode || "USD"} ${amount} (${period}d)`,
        status: "Bid Sent",
        kind: "freelance"
      });
      hideProject(selectedProject.id);
      if (mobileBidDialog.open) mobileBidDialog.close();
      showToast("🎉 Bid placed directly on Freelancer.com & added to Tracker!", "success");
    } catch (err) {
      showToast("Bid failed: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "🚀 Submit Bid via Freelancer API";
    }
  }

  // --- Client Inbox & AI Smart Reply ---
  async function syncFreelancerInbox() {
    if (!settings.freelancerToken) {
      $("inboxAuthNotice").classList.remove("hidden");
      return;
    }
    const btn = $("inboxRefreshBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Syncing...";
    try {
      const res = await fetch("/api/freelancer/messages", {
        headers: { "X-Freelancer-Token": settings.freelancerToken }
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Failed to load inbox");

      $("inboxAuthNotice").classList.add("hidden");
      const threads = data.threads || [];
      const users = data.users || {};
      const listEl = $("inboxThreadsList");
      listEl.innerHTML = "";

      if (threads.length === 0) {
        listEl.innerHTML = `<div class="empty-box">No active message threads on Freelancer.com yet.</div>`;
        return;
      }

      threads.forEach(th => {
        const item = document.createElement("div");
        item.className = `thread-item${activeThreadId === th.id ? " active" : ""}`;
        const lastMsg = th.message?.message || "Click to load conversation...";
        const unread = th.unread_count ? `<span class="badge badge-fresh">${th.unread_count} new</span>` : "";
        item.innerHTML = `
          <div class="card-top">
            <strong>Thread #${th.id}</strong>
            ${unread}
          </div>
          <span class="muted">${escapeHtml(lastMsg.slice(0, 95))}</span>
        `;
        item.addEventListener("click", () => openFreelancerThread(th.id, users));
        listEl.appendChild(item);
      });
      showToast(`✓ Loaded ${threads.length} client message threads`, "success");
    } catch (err) {
      showToast("Inbox sync failed: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "🔄 Sync Inbox";
    }
  }

  async function openFreelancerThread(threadId) {
    activeThreadId = threadId;
    $("chatPanelTitle").textContent = `💬 Live Chat — Thread #${threadId}`;
    $("chatPanelSub").textContent = "Use quick reply chips below or type your reply and send directly via API";
    $("sendThreadReplyBtn").classList.remove("hidden");
    $("liveThreadMessages").classList.remove("hidden");
    $("liveThreadMessages").innerHTML = `<div class="muted">Loading messages...</div>`;

    try {
      const res = await fetch(`/api/freelancer/messages?threadId=${encodeURIComponent(threadId)}`, {
        headers: { "X-Freelancer-Token": settings.freelancerToken }
      });
      const data = await res.json();
      const msgs = (data.messages || []).slice().reverse();
      const myId = settings.freelancerUser?.id;

      $("liveThreadMessages").innerHTML = msgs.map(m => `
        <div class="chat-bubble${m.from_user === myId ? " mine" : ""}">
          ${escapeHtml(m.message || "")}
        </div>
      `).join("") || `<div class="muted">No messages yet.</div>`;

      const lastClient = msgs.slice().reverse().find(m => m.from_user !== myId);
      if (lastClient?.message) {
        $("clientMsgInput").value = lastClient.message;
        $("replyDraftInput").value = buildSmartChatReply(lastClient.message, "smart");
      }
    } catch (err) {
      showToast("Could not load thread: " + err.message, "error");
    }
  }

  async function sendFreelancerThreadReply() {
    if (!activeThreadId || !settings.freelancerToken) return;
    const message = $("replyDraftInput").value.trim();
    if (!message) return showToast("Write or generate a reply first.", "error");

    const btn = $("sendThreadReplyBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Sending...";
    try {
      const res = await fetch("/api/freelancer/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Freelancer-Token": settings.freelancerToken
        },
        body: JSON.stringify({ threadId: activeThreadId, message })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Send failed");
      $("replyDraftInput").value = "";
      showToast("📨 Reply sent to client!", "success");
      await openFreelancerThread(activeThreadId);
    } catch (err) {
      showToast("Reply failed: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "📨 Send Reply via API";
    }
  }

  function buildSmartChatReply(lastMsg, mode = "smart") {
    const name = profile.basicInfo?.fullName || "Sumit Singh";
    const yrs = profile.workExperience?.yearsOfExperience || "4+";
    const portfolio = profile.basicInfo?.portfolio || "";
    const github = profile.basicInfo?.gitHub || "";
    const linkedin = profile.basicInfo?.linkedIn || "";
    const m = String(lastMsg || "").toLowerCase();

    if (mode === "specs") {
      return `Thanks for reaching out! To give you an exact timeline and cleanest solution, could you share:\n1. Any screenshots, existing files/repo, or reference links?\n2. Your priority features or fixes?\n3. Your target deadline?\n\nOnce I review these, I can start immediately.`;
    }
    if (mode === "portfolio") {
      return `Sure! Here is a quick look at my work (${yrs} yrs experience in Android/Kotlin/Flutter, Excel automation & AI-powered software):\n${portfolio ? `• Live App / Portfolio: ${portfolio}\n` : ""}${github ? `• GitHub: ${github}\n` : ""}${linkedin ? `• LinkedIn: ${linkedin}\n` : ""}\nI am available immediately and happy to share a milestone plan.`;
    }
    if (mode === "quote") {
      return `That is completely doable — I can start today and deliver a clean, thoroughly tested result with regular progress updates. If you're ready, we can kick off the first milestone right away!`;
    }

    if (/price|budget|cost|quote|rate|how much/i.test(m)) {
      return `Thanks for asking! I can keep the pricing fair and transparent within your budget range using clear milestones so you only pay as you see working progress. Could you share the exact list of screens/items so I can lock in the final quote?`;
    }
    if (/time|when|deadline|how long|days|urgent|asap|available/i.test(m)) {
      return `I am available to start immediately! I can share the first working build/update within 24–48 hours and keep you updated daily until completion.`;
    }
    if (/bug|crash|error|fix|issue|broken/i.test(m)) {
      return `I can diagnose and fix this quickly! Please share the error log, repo/file access, or steps to reproduce — I'll pinpoint the root cause and deliver a clean, tested fix.`;
    }
    if (/excel|sheet|vba|macro|formula|dashboard/i.test(m)) {
      return `I can definitely improve and automate your spreadsheet! Please share a sample copy of the Excel/Google Sheet and the exact output you need — I'll make it fast, clean, and error-free.`;
    }
    if (/call|zoom|meet|interview|discuss/i.test(m)) {
      return `I'd be happy to jump on a quick 10–15 minute call to go over your requirements! Let me know a time slot that works best in your timezone.`;
    }
    return `Hi! Thanks for your message — I've reviewed your requirement and I'm ready to get started right away. Could you share any existing files or key priorities so I can send an exact plan?\n\nBest,\n${name}`;
  }

  // --- Full-Time & Govt CS Jobs ---
  async function loadJobs() {
    const role = $("jobRoleInput").value.trim() || "Senior Android Developer";
    const location = $("jobLocationSelect").value || "Delhi NCR";
    $("jobsList").innerHTML = `<div class="empty-box">⏳ Fetching live India, Govt CS/PSU &amp; Global openings for "${escapeHtml(role)}"...</div>`;

    try {
      const qs = new URLSearchParams({ role, location, skills: profile.workExperience?.skills || "" }).toString();
      const res = await fetch(`/api/jobs?${qs}`);
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Failed to fetch jobs");

      jobsList = data.jobs || [];
      const c = data.counts || {};
      $("navBadgeJobs").textContent = c.all || jobsList.length;
      $("jCntIndia").textContent = c.india || 0;
      $("jCntGovt").textContent = c.govt || 0;
      $("jCntIntl").textContent = c.international || 0;
      $("jCntAll").textContent = c.all || 0;
      renderJobs();
    } catch (err) {
      $("jobsList").innerHTML = `<div class="empty-box">⚠️ ${escapeHtml(err.message)}</div>`;
    }
  }

  function renderJobs() {
    const list = activeJobCat === "all" ? jobsList : jobsList.filter(j => j.category === activeJobCat);
    const el = $("jobsList");
    el.innerHTML = "";
    if (!list.length) {
      el.innerHTML = `<div class="empty-box">No jobs found in this category.</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    list.forEach(j => {
      const card = document.createElement("article");
      card.className = "project-card";
      card.innerHTML = `
        <div class="card-top">
          <div class="card-title">${escapeHtml(j.title)}</div>
          <span class="badge badge-open">⚡ ${j.matchScore || 85}% Match</span>
        </div>
        <div class="card-meta">
          <span class="badge badge-source">${escapeHtml(j.source || "Direct")}</span>
          <strong>${escapeHtml(j.company)}</strong>
          <span>📍 ${escapeHtml(j.location)}</span>
          ${j.salary ? `<span class="badge badge-budget">💰 ${escapeHtml(j.salary)}</span>` : ""}
        </div>
        <div class="card-footer">
          <button type="button" class="btn btn-secondary btn-xs btn-track-job">✅ Track</button>
          <a href="${escapeHtml(j.url)}" target="_blank" rel="noopener" class="btn btn-primary btn-xs">🚀 Apply Online ↗</a>
        </div>
      `;
      card.querySelector(".btn-track-job").addEventListener("click", () => {
        addToTracker({ id: j.id, title: `${j.title} — ${j.company}`, source: j.source, url: j.url, amount: j.salary || "Full-Time", status: "Applied", kind: "job" });
        showToast("✅ Job added to Tracker!", "success");
      });
      frag.appendChild(card);
    });
    el.appendChild(frag);
  }

  // --- Bid & Application Tracker ---
  function addToTracker(item) {
    const exists = trackerItems.findIndex(x => x.id === item.id || x.url === item.url);
    const entry = { ...item, savedAt: new Date().toISOString() };
    if (exists >= 0) trackerItems[exists] = entry;
    else trackerItems.unshift(entry);
    saveJson("fhub_tracker", trackerItems);
    renderTracker();
  }

  function renderTracker() {
    $("navBadgeTracker").textContent = trackerItems.length;
    const el = $("trackerList");
    el.innerHTML = "";
    if (!trackerItems.length) {
      el.innerHTML = `<div class="empty-box">No bids or applications tracked yet. Bid on any project or click "✅ Track as Bid" to see it here.</div>`;
      return;
    }

    const statuses = ["Saved", "Bid Sent", "Client Replied", "Interview", "Won", "Applied", "Rejected"];
    trackerItems.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "tracker-row";
      row.innerHTML = `
        <div class="tracker-info">
          <strong>${escapeHtml(item.title)}</strong>
          <span class="muted">${escapeHtml(item.source)} &bull; ${escapeHtml(item.amount || "")} &bull; ${new Date(item.savedAt).toLocaleDateString()}</span>
        </div>
        <div class="tracker-controls">
          <select aria-label="Status">
            ${statuses.map(s => `<option value="${s}" ${item.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener" class="btn btn-secondary btn-xs">Open ↗</a>
          <button type="button" class="btn btn-secondary btn-xs btn-del-track">✕</button>
        </div>
      `;
      row.querySelector("select").addEventListener("change", e => {
        trackerItems[idx].status = e.target.value;
        saveJson("fhub_tracker", trackerItems);
      });
      row.querySelector(".btn-del-track").addEventListener("click", () => {
        trackerItems.splice(idx, 1);
        saveJson("fhub_tracker", trackerItems);
        renderTracker();
      });
      el.appendChild(row);
    });
  }

  // --- Settings, Freelancer API Token & Universal 1-Click Autofill Bookmarklet ---
  function populateSettingsUI() {
    $("cfgFreelancerToken").value = settings.freelancerToken || "";
    $("cfgGeminiKey").value = settings.geminiKey || "";
    $("profName").value = profile.basicInfo?.fullName || "";
    $("profEmail").value = profile.basicInfo?.email || "";
    $("profPhone").value = profile.basicInfo?.phone || "";
    $("profCity").value = profile.basicInfo?.city || "";
    $("profPortfolio").value = profile.basicInfo?.portfolio || "";
    $("profGithub").value = profile.basicInfo?.gitHub || "";
    $("profLinkedin").value = profile.basicInfo?.linkedIn || "";
    $("profRole").value = profile.workExperience?.currentRole || "";
    $("profExp").value = profile.workExperience?.yearsOfExperience || "";
    $("profSkills").value = profile.workExperience?.skills || "";
  }

  function updateApiStatusPill() {
    const pill = $("apiStatusPill");
    if (settings.freelancerToken && settings.freelancerUser?.username) {
      pill.textContent = `🟢 API: @${settings.freelancerUser.username}`;
      pill.classList.add("connected");
    } else if (settings.freelancerToken) {
      pill.textContent = "🟡 API Token Saved";
      pill.classList.remove("connected");
    } else {
      pill.textContent = "🔌 API: Not Connected";
      pill.classList.remove("connected");
    }
  }

  async function verifyFreelancerToken() {
    const token = $("cfgFreelancerToken").value.trim();
    if (!token) return showToast("Paste your Freelancer.com OAuth token first.", "error");

    const btn = $("testFlTokenBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Verifying...";
    try {
      const res = await fetch("/api/freelancer/me", {
        headers: { "X-Freelancer-Token": token }
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || "Invalid token");

      settings.freelancerToken = token;
      settings.freelancerUser = data.user;
      saveJson("fhub_settings", settings);
      updateApiStatusPill();
      $("tokenVerifyMsg").textContent = `✅ Connected as ${data.user.publicName} (@${data.user.username}, ID: ${data.user.id})`;
      showToast(`✅ Freelancer.com connected as @${data.user.username}!`, "success");
    } catch (err) {
      $("tokenVerifyMsg").textContent = `❌ ${err.message}`;
      showToast("Token check failed: " + err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "🔌 Verify Token";
    }
  }

  function updateAutofillBookmarklet() {
    const data = {
      name: profile.basicInfo?.fullName || "",
      email: profile.basicInfo?.email || "",
      phone: profile.basicInfo?.phone || "",
      city: profile.basicInfo?.city || "",
      linkedin: profile.basicInfo?.linkedIn || "",
      github: profile.basicInfo?.gitHub || "",
      portfolio: profile.basicInfo?.portfolio || "",
      pitch: localStorage.getItem("fhub_last_pitch") || ""
    };
    const code = `(function(){const d=${JSON.stringify(data)};const set=(el,v)=>{if(!v||el.value)return 0;const p=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;const s=Object.getOwnPropertyDescriptor(p,'value')?.set;if(s)s.call(el,v);else el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));el.style.outline='2px solid #10b981';return 1;};let n=0;document.querySelectorAll('input,textarea').forEach(el=>{if(el.disabled||el.readOnly||el.type==='hidden')return;const m=(el.name+' '+el.id+' '+el.placeholder+' '+(el.getAttribute('aria-label')||'')).toLowerCase();if(/email/.test(m))n+=set(el,d.email);else if(/phone|mobile|tel/.test(m))n+=set(el,d.phone);else if(/linkedin/.test(m))n+=set(el,d.linkedin);else if(/github/.test(m))n+=set(el,d.github);else if(/portfolio|website|url/.test(m))n+=set(el,d.portfolio);else if(/city|location/.test(m))n+=set(el,d.city);else if(/name/.test(m)&&!/company|user/.test(m))n+=set(el,d.name);else if(el.tagName==='TEXTAREA'&&/proposal|cover|pitch|description|message/.test(m))n+=set(el,d.pitch);});alert('⚡ Autofilled '+n+' field(s)!');})();`;
    $("autofillBookmarklet").href = "javascript:" + encodeURIComponent(code);
  }

  function setupDialogFallback() {
    if (!mobileBidDialog) return;
    mobileBidDialog.addEventListener("close", () => {
      mobileBidDialog.returnValue = "";
      if (studioContent.parentNode !== bidStudioPane) {
        bidStudioPane.appendChild(studioContent);
      }
    });
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, d) => {
        const r = d.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let downOut = false;
      mobileBidDialog.addEventListener("pointerdown", e => { downOut = outside(e, mobileBidDialog); });
      mobileBidDialog.addEventListener("pointerup", e => { if (downOut && outside(e, mobileBidDialog)) mobileBidDialog.close(); });
    }
  }
})();
