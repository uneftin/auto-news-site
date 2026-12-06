import { topics, regions } from "./edition.js";

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function allowedKeys(value, keys) {
  requireValue(value && typeof value === "object" && Object.keys(value).every(k => keys.includes(k)), "Unexpected public fields");
}

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function normalizedTitle(title) {
  return title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function sourceKey(raw) {
  const url = new URL(raw);
  requireValue(url.protocol === "https:" && !url.username && !url.password, "Invalid source URL");
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.href;
}

function validDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date);
  return Number.isFinite(+parsed) && parsed.toISOString().startsWith(date);
}

export function validateEdition(edition) {
  allowedKeys(edition, ["mode", "revision", "updatedAt", "stories"]);
  requireValue(["demo", "live"].includes(edition.mode), "Unknown edition mode");
  const live = edition.mode === "live";
  requireValue(Number.isSafeInteger(edition.revision) && (live ? edition.revision > 0 : edition.revision === 0), "Invalid revision");
  if (live) {
    requireValue(typeof edition.updatedAt === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(edition.updatedAt) && Number.isFinite(Date.parse(edition.updatedAt)), "Timestamp with timezone required");
  }
  requireValue(Array.isArray(edition.stories) && edition.stories.length > 0, "An edition must contain stories");
  const ids = new Set();
  const titles = new Set();
  for (const s of edition.stories) {
    allowedKeys(s, ["id", "type", "title", "kicker", "topic", "region", "eventDate", "image", "sources", "facts"]);
    if (s.image) allowedKeys(s.image, ["src", "alt"]);
    requireValue(typeof s.id === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id) && !ids.has(s.id), "Missing or duplicated event ID");
    ids.add(s.id);
    requireValue(text(s.title) && !titles.has(normalizedTitle(s.title)), "Missing or duplicated headline");
    titles.add(normalizedTitle(s.title));
    requireValue(["report", "explainer"].includes(s.type) && text(s.kicker), "Factual report or explainer required");
    requireValue(topics.some(t => t.id === s.topic), "Unknown topic");
    requireValue(!s.region || regions.some(r => r.id === s.region), "Unknown region");
    if (live && (s.type === "report" || s.eventDate !== undefined)) {
      requireValue(validDay(s.eventDate), "Invalid event date");
    }
    if (s.image) requireValue(/^assets\/photos\/[\w-]+\.jpg$/.test(s.image.src) && text(s.image.alt), "Invalid image");
    requireValue(Array.isArray(s.sources) && s.sources.length > 0, "Sources required");
    const urls = new Set();
    for (const source of s.sources) {
      allowedKeys(source, ["name", "url"]);
      requireValue(text(source.name) && text(source.url), "Source name and URL required");
      const url = sourceKey(source.url);
      requireValue(!urls.has(url), "Repeated source URL");
      urls.add(url);
    }
    requireValue(Array.isArray(s.facts) && s.facts.length > 0, "Facts required");
    for (const fact of s.facts) {
      allowedKeys(fact, ["text", "sources"]);
      requireValue(text(fact.text) && Array.isArray(fact.sources) && fact.sources.length > 0, "Each factual statement needs evidence");
      requireValue(fact.sources.every(n => Number.isInteger(n) && n >= 1 && n <= s.sources.length), "Unknown evidence reference");
    }
  }
}
