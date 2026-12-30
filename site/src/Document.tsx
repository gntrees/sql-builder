import type { ParentProps } from "solid-js";
import { HydrationScript } from "@solidjs/web";

const THEME_INIT = `(function(){try{var stored=localStorage.getItem("sql-builder-theme");if(stored!=="light"&&stored!=="dark"){stored=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=stored;document.documentElement.classList.toggle("dark",stored==="dark");}catch(error){document.documentElement.dataset.theme="light";document.documentElement.classList.remove("dark");}})();`;

export default function Document(props: ParentProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#fcfcfc" />
        <meta property="og:title" content="sql-builder" />
        <meta
          property="og:description"
          content="A Drizzle-compatible SQL builder and Prisma schema codegen sourced in Lingua Tungga, emitted as TypeScript, Python, and Go for Postgres, MySQL, and SQLite."
        />
        <meta property="og:type" content="website" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="mask-icon" href="/brand/tree-mark.svg" color="#2456d6" />
        <script innerHTML={THEME_INIT} />
        <HydrationScript />
      </head>
      <body>{props.children}</body>
    </html>
  );
}
