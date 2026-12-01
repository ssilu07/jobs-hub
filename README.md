# ⚡ Freelance & Job Command Center (Vercel-Ready Web App)

A full-screen & Antigravity Side-Browser responsive web dashboard for:
- **🕷️ Live Multi-Source Freelance Crawler**: Crawls **only currently OPEN & latest** client projects worldwide (Freelancer.com Active API, PeoplePerHour Open Feed, Twine Briefs, Remote Contracts, GitHub Paid Bounties) — strictly excluding completed/closed gigs.
- **🚀 Direct Bid Studio (Official Freelancer.com REST API)**: Inspect projects, auto-generate tailored pitches (with optional Gemini AI polish), and submit bids directly from one dashboard — zero tab-hopping!
- **💬 Client Inbox & AI Smart Reply Co-Pilot**: Read & reply to Freelancer.com client message threads directly via Official API, plus a universal AI reply drafter for Upwork, PeoplePerHour, and WhatsApp.
- **🎯 Full-Time & Govt CS/PSU Jobs**: Live India, Govt CS/PSU, and Out-of-India tech openings.
- **⚡ Universal 1-Click Autofill Bookmarklet**: Drag once to your bookmarks bar to autofill job forms & bid pages on any website without needing an extension.

---

## 🖥️ Run Locally (Zero Dependencies)

```bash
cd freelance-hub
npm start
```
Open `http://127.0.0.1:3000` (works great in Chrome or inside Antigravity Side Browser!).

---

## 🚀 Deploy to Vercel via GitHub (3 Steps)

1. **Create a new GitHub repository** (e.g. `freelance-hub`) on https://github.com/new.
2. Push this `freelance-hub/` folder to your repo:
   ```bash
   cd freelance-hub
   git init
   git add .
   git commit -m "Initial commit: Freelance & Job Command Center"
   git branch -M main
   git remote add origin https://github.com/<your-username>/freelance-hub.git
   git push -u origin main
   ```
3. Go to **https://vercel.com/new** → Import `freelance-hub` → Click **Deploy** (zero build configuration needed — `vercel.json` + `/api/*` serverless functions work automatically!).

---

## 🔑 Connect Official Freelancer.com API (For Direct Bidding & Client Inbox)

1. Open https://accounts.freelancer.com/settings/develop and create a Personal Access Token (enable **Projects/Bids** and **Messages** scopes).
2. In the website, open **⚙️ Profile & Autofill** → paste your token → click **🔌 Verify Token**.
3. Now you can place bids and reply to client messages directly inside the dashboard!
