import { defineConfig } from "vitepress";

const repo = "https://github.com/degun-osint/obsidian-rhino-pdf-export";

export default defineConfig({
  title: "Rhino PDF Export",
  description: "Export Obsidian notes to styled PDFs with configurable themes.",
  lang: "en",
  base: "/obsidian-rhino-pdf-export/",
  cleanUrls: true,
  lastUpdated: false,
  head: [["meta", { name: "theme-color", content: "#1f4e79" }]],
  vite: {
    // The settings reference reads the plugin's own field registry.
    server: { fs: { allow: [".."] } },
  },
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide/getting-started", activeMatch: "/guide/" },
      { text: "Settings", link: "/reference/settings", activeMatch: "/reference/" },
      { text: "Changelog", link: `${repo}/blob/main/CHANGELOG.md` },
      {
        text: "Links",
        items: [
          { text: "Obsidian plugin page", link: "https://community.obsidian.md/plugins/rhino-pdf-export" },
          { text: "Oscar Zulu", link: "https://oscarzulu.org" },
          { text: "La Manufacture Française d'OSINT", link: "https://manufacture-osint.fr" },
        ],
      },
    ],
    sidebar: [
      {
        text: "Start",
        items: [
          { text: "Getting started", link: "/guide/getting-started" },
          { text: "The demo folder", link: "/guide/demo" },
          { text: "Where settings live", link: "/guide/configuration" },
          { text: "Exporting", link: "/guide/exporting" },
        ],
      },
      {
        text: "Laying out a document",
        items: [
          { text: "Pages, cover and contents", link: "/guide/page-layout" },
          { text: "Header and footer", link: "/guide/header-footer" },
          { text: "Colors, headings and fonts", link: "/guide/typography" },
          { text: "Components", link: "/guide/components" },
          { text: "Tables across pages", link: "/guide/tables" },
          { text: "Content blocks", link: "/guide/content-blocks" },
        ],
      },
      {
        text: "Themes",
        items: [
          { text: "Managing themes", link: "/guide/themes" },
          { text: "Theme editor", link: "/guide/theme-editor" },
          { text: "Custom CSS", link: "/guide/custom-css" },
          { text: "Writing with an AI assistant", link: "/guide/ai-assistants" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "All settings", link: "/reference/settings" },
          { text: "Text variables", link: "/reference/variables" },
          { text: "Limitations", link: "/guide/limitations" },
          { text: "Privacy and network", link: "/guide/privacy" },
          { text: "Development", link: "/guide/development" },
        ],
      },
    ],
    socialLinks: [{ icon: "github", link: repo }],
    search: { provider: "local" },
    editLink: {
      pattern: `${repo}/edit/main/docs/:path`,
      text: "Edit this page on GitHub",
    },
    footer: {
      message:
        'By <a href="https://oscarzulu.org">Oscar Zulu</a> · ' +
        '<a href="https://manufacture-osint.fr">La Manufacture Française d\'OSINT</a>',
      copyright: "Released under the GPL-3.0 license.",
    },
    outline: [2, 3],
  },
});
