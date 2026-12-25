import "../index.css";

// Loaded with <link> because the CSS build drops remote @import rules.
const APP_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Anton&family=Bangers&family=Comic+Neue:wght@400;700&display=swap";


export const metadata = {
  title: "Easyware - Free tools for social media creators",
  description: "Make clips, plan posts, find your niche, design thumbnails and track sponsor deals. Free, no account needed.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={APP_FONTS_URL} />
      </head>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `
try {
  if (localStorage.getItem('darkMode') === 'true') {
    document.documentElement.classList.add('dark');
  }
} catch {}
`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
