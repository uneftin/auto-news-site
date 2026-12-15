import { validateEdition } from "./feed-schema.js";
import { regions, topics } from "./edition.js";

const storageKey = "ikar-hayom.preferences";
const legacyStorageKey = "ikar-hayom.topics";
const legacyOptionIds = ["technology", "science", "world", "local"];
const allTopicIds = new Set(topics.map(({ id }) => id));
const allOptionIds = [...allTopicIds, ...regions.map(({ id }) => id)];
const sections = [
  { id: "personal", label: "בשבילי" },
  { id: "technology", label: "טכנולוגיה", field: "topic" },
  { id: "science", label: "מדע", field: "topic" },
  ...regions.map((region) => ({ ...region, field: "region" })),
];
const sectionButtons = document.querySelector("#section-buttons");
const feed = document.querySelector("#feed");
const dayNav = document.querySelector("#day-nav");
const dateLabel = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("he-IL", { weekday: "long", timeZone: "UTC" });
const feedTitle = document.querySelector("#feed-title");
const feedStatus = document.querySelector("#feed-status");
const background = document.querySelector("#background");
const backgroundStories = document.querySelector("#background-stories");
const backgroundLink = document.querySelector("#background-link");
const preferences = document.querySelector("#preferences");
const preferencesButton = document.querySelector("#preferences-button");
const preferencesForm = document.querySelector("#preferences-form");
const storageNote = document.querySelector(".storage-note");

let stories = [];
let activeSection = "personal";
let selectedOptions = readPreferences();

function readPreferences() {
  try {
    const savedOptions = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(savedOptions)) {
      return allOptionIds.filter((id) => savedOptions.includes(id));
    }
    const legacyOptions = JSON.parse(localStorage.getItem(legacyStorageKey));
    if (Array.isArray(legacyOptions)) {
      return allOptionIds.filter((id) => !legacyOptionIds.includes(id) || legacyOptions.includes(id));
    }
  } catch {
    // The edition still works when browser storage is unavailable.
  }
  return allOptionIds;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function showSection(id) {
  activeSection = id;
  const section = sections.find((item) => item.id === id);
  const filtered = stories.filter((story) => {
    if (section.field) return story[section.field] === id;
    const topic = allTopicIds.has(story.topic) ? story.topic : "other";
    return selectedOptions.includes(topic) && (!story.region || selectedOptions.includes(story.region));
  });
  for (const button of sectionButtons.children) {
    button.setAttribute("aria-pressed", String(button.dataset.section === id));
  }
  feedTitle.textContent = section.label;
  const headlines = filtered.filter((story) => story.type === "report");
  const explainers = filtered.filter((story) => story.type === "explainer");
  feedStatus.textContent = `${section.label} · ${headlines.length} ידיעות · ${explainers.length} כתבות רקע`;
  backgroundStories.replaceChildren(...explainers.map((story) => renderStory(story, false)));
  background.hidden = explainers.length === 0;
  backgroundLink.hidden = background.hidden;

  feed.replaceChildren();
  dayNav.replaceChildren();
  dayNav.hidden = !headlines.length;
  if (!headlines.length) {
    const empty = element("div", "feedback");
    empty.append(element("p", "", "אין ידיעות במדור הזה בגיליון הנוכחי."));
    if (!section.field) {
      const edit = element("button", "solid-button", "פתיחת העדפות");
      edit.type = "button";
      edit.addEventListener("click", openPreferences);
      empty.append(edit);
    }
    feed.append(empty);
    return;
  }

  const days = new Map();
  for (const story of headlines) {
    const day = story.eventDate || "";
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(story);
  }
  for (const day of [...days.keys()].sort().reverse()) {
    const reports = days.get(day);
    const group = element("section", "news-day");
    group.id = "day-" + (day || "undated");
    const date = day && new Date(day);
    const label = day ? dateLabel.format(date) : "ללא תאריך";
    const week = day ? weekday.format(date) : "בגיליון";
    const heading = element("h3", "day-heading", week + " · " + label);
    heading.id = group.id + "-title";
    group.setAttribute("aria-labelledby", heading.id);
    group.append(heading);

    const link = element("a", "day-link");
    link.href = "#" + group.id;
    link.append(element("span", "", week), element("strong", "", label));
    dayNav.append(link);

    const grid = element("div", "story-grid");
    const leadCount = feed.childElementCount === 0 ? (reports.length >= 5 ? 3 : 1) : 0;
    if (leadCount) {
      const leads = element("div", "lead-stories");
      leads.append(renderStory(reports[0], true));
      if (leadCount > 1) {
        const side = element("div", "secondary-leads");
        side.append(...reports.slice(1, leadCount).map(story => renderStory(story, true)));
        leads.append(side);
      }
      group.append(leads);
    }
    grid.append(...reports.slice(leadCount).map(story => renderStory(story, false)));
    if (grid.childElementCount) group.append(grid);
    feed.append(group);
  }
  updateReadingDay();
}

function updateReadingDay() {
  if (!dayNav.children.length) return;
  const threshold = dayNav.offsetHeight + 16;
  let current = 0;
  for (let index = 1; index < feed.children.length; index++) {
    if (feed.children[index].getBoundingClientRect().top > threshold) break;
    current = index;
  }
  if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1) {
    current = feed.childElementCount - 1;
  }
  const link = dayNav.children[current];
  const previous = dayNav.querySelector("[aria-current]");
  if (previous !== link) {
    previous?.removeAttribute("aria-current");
    link.setAttribute("aria-current", "date");
    const bounds = dayNav.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      dayNav.scrollBy({ left: (item.left + item.right - bounds.left - bounds.right) / 2 });
    }
  }
}

let scrollFrame = 0;
function scheduleReadingDay() {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    updateReadingDay();
  });
}
window.addEventListener("scroll", scheduleReadingDay, { passive: true });
const resizeObserver = new ResizeObserver(() => {
  feed.style.setProperty("--day-nav-height", dayNav.offsetHeight + "px");
  scheduleReadingDay();
});
resizeObserver.observe(feed);
resizeObserver.observe(dayNav);

function renderStory(story, isFeatured) {
  const article = element("article", isFeatured ? "story featured" : "story brief");
  if (story.image) {
    const image = element("img", "story-image");
    image.src = story.image.src;
    image.alt = story.image.alt;
    image.decoding = "async";
    if (isFeatured) image.fetchPriority = "high";
    else image.loading = "lazy";
    article.append(image);
  }

  const copy = element("div", "story-copy");
  copy.append(element("p", "kicker", story.kicker));
  copy.append(element(story.type === "report" ? "h4" : "h3", "story-title", story.title));
  const details = element("details");
  details.append(element("summary", "", "פרטים ומקורות"));
  if (story.type === "explainer" && story.eventDate) details.append(element("small", "", "תאריך האירוע · " + story.eventDate));
  for (const [index, fact] of story.facts.entries()) {
    const line = element("p", "story-fact", fact.text);
    for (const number of fact.sources) {
      const source = story.sources[number - 1];
      const link = element("a", "source-link", source.name);
      link.href = source.url;
      line.append(" ", link);
    }
    if (isFeatured && index === 0) copy.append(line);
    else details.append(line);
  }
  if (details.childElementCount > 1) copy.append(details);
  article.append(copy);
  return article;
}

function openPreferences() {
  for (const input of preferencesForm.querySelectorAll("input")) {
    input.checked = selectedOptions.includes(input.value);
  }
  preferences.showModal();
}

for (const section of sections) {
  const button = element("button", "section-button", section.label);
  button.type = "button";
  button.dataset.section = section.id;
  button.addEventListener("click", () => showSection(section.id));
  sectionButtons.append(button);
}
sectionButtons.append(backgroundLink);

function renderPreferenceOptions(selector, options) {
  const container = document.querySelector(selector);
  for (const option of options) {
    const label = element("label", "topic-option");
    const input = element("input");
    input.type = "checkbox";
    input.name = "option";
    input.value = option.id;
    label.append(input, element("span", "", option.label));
    container.append(label);
  }
}

renderPreferenceOptions("#topic-options", topics);
renderPreferenceOptions("#region-options", regions);

preferencesButton.addEventListener("click", openPreferences);
preferencesButton.disabled = false;
document.querySelector("#cancel-preferences").addEventListener("click", () => preferences.close());
preferencesForm.addEventListener("submit", (event) => {
  event.preventDefault();
  selectedOptions = new FormData(preferencesForm).getAll("option");
  try {
    localStorage.setItem(storageKey, JSON.stringify(selectedOptions));
  } catch {
    storageNote.textContent = "הדפדפן שומר את הבחירה רק כל עוד הגיליון פתוח.";
  }
  preferences.close();
  showSection(activeSection);
  preferencesButton.focus();
});

async function loadEdition() {
  try {
    const response = await fetch("./feed.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Failed to load edition");
    const edition = await response.json();
    validateEdition(edition);
    stories = edition.stories;
    document.querySelector(".edition-label").textContent = edition.mode === "demo"
      ? "גיליון לדוגמה"
      : "עודכן " + new Date(edition.updatedAt).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
    showSection(activeSection);
  } catch {
    feed.replaceChildren(element("p", "feedback", "טעינת הגיליון נכשלה. אפשר לנסות שוב."));
    const retry = element("button", "quiet-button", "ניסיון נוסף");
    retry.addEventListener("click", loadEdition);
    feed.append(retry);
  }
}
loadEdition();
