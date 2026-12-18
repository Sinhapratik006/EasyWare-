import "../index.css";
import { ResumeProvider } from "../context/ResumeContext";

// Loaded with <link> because the CSS build drops remote @import rules.
const APP_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Anton&family=Bangers&family=Comic+Neue:wght@400;700&display=swap";

// Fonts used by src/templates/standardTemplates.js
const RESUME_FONTS = [
  "EB+Garamond",
  "Lato",
  "Source+Sans+3",
  "Source+Serif+4",
  "IBM+Plex+Sans",
  "Merriweather",
  "Roboto",
  "Lora",
  "Inter",
  "Open+Sans",
  "Libre+Baskerville",
  "Work+Sans",
];
const RESUME_FONTS_URL = `https://fonts.googleapis.com/css2?${RESUME_FONTS.map(
  (name) => `family=${name}:ital,wght@0,400;0,700;1,400`,
).join("&")}&display=swap`;

export const metadata = {
  title: "Easyware - Resume builder and free tools",
  description: "Build a resume and use free tools for creators and developers.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={APP_FONTS_URL} />
        <link rel="stylesheet" href={RESUME_FONTS_URL} />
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
        <ResumeProvider>{children}</ResumeProvider>
      </body>
    </html>
  );
}
