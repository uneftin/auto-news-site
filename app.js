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
  const [featured, ...otherStories] = headlines;
  feed.classList.toggle("single-story", otherStories.length === 0);
  if (!featured) {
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

  feed.append(renderStory(featured, true));
  if (otherStories.length) {
    const list = element("section", "story-list");
    list.setAttribute("aria-label", "עוד בגיליון");
    list.append(...otherStories.map((story) => renderStory(story, false)));
    feed.append(list);
  }
}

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
  copy.append(element("h3", "story-title", story.title));
  const content = isFeatured ? copy : element("details");
  if (!isFeatured) content.append(element("summary", "", "פרטים ומקורות"));
  if (story.eventDate) content.append(element("small", "", "תאריך האירוע · " + story.eventDate));
  for (const fact of story.facts) {
    const line = element("p", "story-fact", fact.text);
    for (const number of fact.sources) {
      const source = story.sources[number - 1];
      const link = element("a", "source-link", source.name);
      link.href = source.url;
      line.append(" ", link);
    }
    content.append(line);
  }
  if (!isFeatured) copy.append(content);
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
