import { regions, stories, topics } from "./edition.js";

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
const preferences = document.querySelector("#preferences");
const preferencesButton = document.querySelector("#preferences-button");
const preferencesForm = document.querySelector("#preferences-form");
const storageNote = document.querySelector(".storage-note");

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
  feedStatus.textContent = filtered.length
    ? `${section.label} · ${filtered.length} כותרות`
    : `${section.label} · אין כותרות להצגה`;
  feed.replaceChildren();

  const [featured, ...otherStories] = filtered;
  feed.classList.toggle("single-story", otherStories.length === 0);
  if (!featured) {
    const empty = element("div", "feedback");
    empty.append(element("p", "", "אין בגיליון הנוכחי כותרות שתואמות את ההעדפות שלך."));
    const edit = element("button", "solid-button", "פתיחת העדפות");
    edit.type = "button";
    edit.addEventListener("click", openPreferences);
    empty.append(edit);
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
  copy.append(element(isFeatured ? "h2" : "h3", "story-title", story.title));
  if (isFeatured) copy.append(element("p", "story-summary", story.summary));

  const link = element("a", "source-link", `לקריאה במקור · ${story.source}`);
  link.href = story.url;
  link.setAttribute("aria-label", `לקריאה במקור · ${story.title} · ${story.source}`);
  copy.append(link);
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

showSection(activeSection);
