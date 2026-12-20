# Easyware

A resume builder and free tools for creators and developers, built with Next.js, React, Tailwind CSS, and Claude AI.

## Features

- Step-by-step wizard across 10 resume sections
- AI-generated summaries, skill suggestions, and ATS scoring
- 16 resume templates: Classic, Modern, Creative, Minimal, Executive, Corporate, Professional, Academic, Technical, Consultant, Compact, Elegant, Clean, Graduate, Finance, and Contemporary
- PDF and DOCX export
- More than 100 tools at `/tools`: code and GitHub, APIs and servers, AI, social media, startups, formatters, converters, generators and calculators
- Six creator tools at `/creator`:
  - Viral Clip Maker: finds moments in a transcript and cuts vertical clips with subtitles from a local file
  - Content Planner: board, calendar, calendar reminders (it does not post for you)
  - Viral Research: live trends from Hacker News and DEV, competitor hook analysis, post ideas
  - Thumbnail Studio: thumbnails, meme cards and variations in saved brand colors
  - Sponsor Deals: deal tracker, outreach email, media kit
  - X Niche & Post Maker: suggests niches from your bio, interests and pasted posts, then writes X posts with AI
- PDF editor and PowerPoint editor at `/tools/pdf-editor` and `/tools/ppt-editor`. Files stay in the browser
- Video to MP3 converter at `/tools/video-to-mp3`, also in the browser
- Landing page at `/` with the creator tools, resume builder (`/resume`), developer tools, sponsors and Buy Me a Coffee (last two set up in `src/config/support.js`)
- Dark and light mode persisted in localStorage
- Auto-save to browser localStorage
- Responsive form/preview workflow

## Setup

```bash
npm install
```

Create a `.env.local` file in the root:

```bash
ANTHROPIC_API_KEY=your_api_key_here
```

Run the app:

```bash
npm run dev
```

Build and start production:

```bash
npm run build
npm run start
```

## Structure

```text
src/
  app/             # Next.js App Router pages and API routes
  components/      # UI, wizard, resume preview and creator tool components
  config/          # Sponsor and Buy Me a Coffee settings
  context/         # Resume state provider and hooks
  editors/         # Reading and writing PDF and PowerPoint files
  creator/         # Logic for the creator tools
  services/        # Client services
  templates/       # Resume templates
  tools/           # Tool definitions, grouped by category (see helpers.js for the format)
  utils/           # Export helpers and step definitions
```

## AI

AI requests are proxied through `src/app/api/ai/route.js`, so the Anthropic API key stays server-side. The route has no login or rate limit: add one before you put the site online, because every visitor's AI request is billed to your key.

Visitors can also choose “Use your own API key” next to any AI button. Their key is saved in their browser, sent with each AI request in the `x-api-key` header, and used instead of yours. The server does not store it.

Everything works without a key, except for the buttons marked AI and the tools that are only AI. Models and their prices are listed in `src/config/models.js`.

## Media downloader

The tool at `/tools/media-downloader` saves videos and photos from public X, Instagram and Pinterest posts. It needs two free programs on the server:

```bash
pip install -U yt-dlp
winget install Gyan.FFmpeg   # macOS: brew install ffmpeg, Linux: apt install ffmpeg
```

Restart the terminal and the app afterwards. If the programs are not on the PATH, set `YTDLP_PATH` and `FFMPEG_PATH` in `.env.local`. Without ffmpeg, some videos save in lower quality or without sound. Update yt-dlp when a platform stops working.

Videos are limited to 500 MB and three run at a time. Hosts that cannot run other programs, such as Vercel, cannot run this tool. Before you offer it on a public site, add a login or rate limit and check the platforms' terms and copyright rules.

## PDF editor

`public/pdfjs` holds fonts and decoders copied from `node_modules/pdfjs-dist`. When you update `pdfjs-dist`, copy its `cmaps`, `standard_fonts`, `iccs` and `wasm` folders again.

## Webhook inspector

Recorded webhooks are kept in the server's memory (`src/services/webhookStore.js`). That works with `npm run start` on one server. On a host that runs several copies, such as Vercel, replace it with a shared store such as Redis.

## Tech Stack

- Next.js
- React
- Tailwind CSS v4
- Lucide React icons
- jsPDF + html2canvas
- docx
- react-hot-toast

Contributor - Pratik Sinha , Shivam Gaur
