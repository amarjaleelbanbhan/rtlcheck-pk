import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JSDOM } from "jsdom";

export function fixtureDoc(name: string): Document {
  const html = readFileSync(join(__dirname, "../../fixtures/pages", name), "utf8");
  return new JSDOM(html, { url: `http://127.0.0.1:4173/${name}` }).window.document;
}

export function htmlDoc(html: string): Document {
  return new JSDOM(html, { url: "https://example.gov.pk/page" }).window.document;
}
