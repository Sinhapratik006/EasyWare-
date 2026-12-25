# Easyware

Free tools for social media creators, built with Next.js, React, Tailwind CSS and Claude AI.

## Features

- Six creator tools at `/creator`:
  - Viral Clip Maker: finds moments in a transcript and cuts vertical clips with subtitles from a local file
  - Content Planner: board, calendar, calendar reminders (it does not post for you)
  - Viral Research: live trends from Hacker News and DEV, competitor hook analysis, post ideas
  - Thumbnail Studio: thumbnails, meme cards and variations in saved brand colors
  - Sponsor Deals: deal tracker, outreach email, media kit
  - X Niche & Post Maker: suggests niches from your bio, interests and pasted posts, then writes X posts with AI
- More tools at `/tools`:
  - Social media: tweet analytics, hook generator, thread converter, media downloader, video to MP3, subtitle studio, content repurposer, competitor tracker, brand voice analyzer
  - Creator basics: text counter, case converter, invisible character finder, color converter, contrast checker, QR code generator
- Landing page at `/` with the creator tools, sponsors and Buy Me a Coffee (last two set up in `src/config/support.js`)
- Dark and light mode, saved in the browser
- Work is saved in the browser. There are no accounts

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
  components/      # UI, creator tool and tool page components
  config/          # Sponsor and Buy Me a Coffee settings
  creator/         # Logic for the creator tools
  services/        # Client services
  tools/           # Tool definitions, grouped by category (see helpers.js for the format)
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

## Tech Stack

- Next.js
- React
- Tailwind CSS v4
- Lucide React icons
- react-hot-toast
- Mediabunny (video to MP3)
- yt-dlp (media downloader)

Contributor - Pratik Sinha , Shivam Gaur
