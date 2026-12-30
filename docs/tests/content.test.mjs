import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

process.chdir(new URL("..", import.meta.url).pathname);
const read = path => readFileSync(path, "utf8");
const sources = readdirSync("src/content/docs", { recursive: true }).filter(file => file.endsWith(".mdx"))
  .map(file => [file, read("src/content/docs/" + file)]);
const base = new URL(process.env.SHIKI_BASE || "/", "https://ks250206.github.io");

test("links and anchors stay inside the built site", () => {
  const pages = readdirSync("dist", { recursive: true }).filter(file => file.endsWith(".html"));
  assert.ok(pages.includes("index.html") && pages.includes("catalog/index.html"));
  const check = (link, origin) => {
    const url = new URL(link, new URL(origin, base));
    if (url.origin !== base.origin) return;
    // The other guides are separate sites.
    if (!url.pathname.startsWith(base.pathname)) return assert.match(url.pathname, /^\/(miyabi|shiki-lang)\//, `${origin}: ${link}`);
    const path = "dist/" + decodeURIComponent(url.pathname.slice(base.pathname.length)) + (url.pathname.endsWith("/") ? "index.html" : "");
    assert.ok(existsSync(path), `${origin}: missing ${link}`);
    if (url.hash) assert.ok(read(path).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${origin}: missing anchor ${link}`);
  };
  for (const page of pages) {
    // Demo links only show the breadcrumb.
    const html = read("dist/" + page).replace(/<nav class="ir-breadcrumb".*?<\/nav>/gs, "");
    for (const [, link] of html.matchAll(/<(?:a|link|script|img)\s[^>]*?\b(?:href|src)="([^"]+)"/g)) {
      if (page !== "404.html" || !link.endsWith("/404/")) check(link, page);
    }
  }
  for (const [, link] of read("../README.md").matchAll(/\]\((https:\/\/ks250206\.github\.io\/[^)]+)\)/g)) check(link, "");
});

test("pages explain every field of the types they show", () => {
  const api = JSON.parse(read("src/generated/api.json"));
  for (const { name, signature } of api.reexports) {
    const type = name.split(".").at(-1);
    if (!signature.startsWith("pub struct")) continue;
    const page = sources.find(([, text]) => [...text.matchAll(/<Api names=\{(\[.*?\])\}/g)].some(m => JSON.parse(m[1]).includes(type)));
    assert.ok(page, type + " has no page");
    for (const [, field] of signature.matchAll(/^\s*pub (\w+):/gm)) {
      assert.ok(page[1].includes("`" + field + "`"), `${page[0]} does not explain ${type}.${field}`);
    }
  }
});

test("the guide uses the Miyabi commit that Iroha uses", () => {
  const rev = read("../shiki.toml").match(/miyabi.*rev = "(\w+)"/)[1];
  assert.ok(read("src/content/docs/guide/start.mdx").includes("--rev " + rev));
  assert.ok(read("demos/shiki.toml").includes(rev));
});
