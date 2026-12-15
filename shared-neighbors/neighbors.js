"use strict";

const controls = document.getElementById("controls");
const query = new URLSearchParams(location.search);
for (const key of ["dataset", "view", "match"]) {
  const field = controls.elements.namedItem(key);
  const choices = Array.from(field.options || field);
  if (choices.some(choice => choice.value === query.get(key))) field.value = query.get(key);
}

const comparisons = {
  "14b": ["1a", "vary_plm_qwen14b", "2a", "plm_overlap_qwen14b", "Qwen3-14B and eight PLMs"],
  "all-qwen": ["1a", "vary_plm_all_qwen", "2a", "plm_overlap_all_qwen", "PLMs at each Qwen3 size"],
  "all-plm": ["1b", "vary_qwen_by_plm", "2b", "qwen_overlap_by_plm", "Qwen3 sizes for each PLM"]
};

function zoom(section, enabled) {
  const button = section.querySelector(".zoom");
  const frame = section.querySelector(".frame");
  frame.classList.toggle("enlarged", enabled);
  frame.scrollTo(0, 0);
  button.setAttribute("aria-pressed", String(enabled));
  button.textContent = enabled ? "Fit to page" : "Zoom in";
}
for (const section of document.querySelectorAll("section")) {
  section.querySelector(".zoom").addEventListener("click", event => {
    zoom(section, event.currentTarget.getAttribute("aria-pressed") !== "true");
  });
}

function setPlot(id, stem, description) {
  const section = document.getElementById(id);
  const image = section.querySelector("img");
  const path = "figures/" + stem;
  image.alt = description;
  if (image.getAttribute("src") === path + ".png") return;
  zoom(section, false);
  section.querySelector(".pdf").href = path + ".pdf";
  section.querySelector(".png").href = path + ".png";
  image.src = path + ".png";
}

function render() {
  const {dataset, view, match} = Object.fromEntries(new FormData(controls));
  const [line, curve, grid, matrix, comparison] = comparisons[view];
  const series = match === "series";
  const cohort = dataset === "cohort0" ? "Cohort0 · 2,048 mixed proteins" : "PF00001 · 2,048 rhodopsin-family GPCRs";
  const context = cohort + " · " + comparison;
  const caption = context + (series ? " · Series-matched queries" : " · Pair-matched queries");
  document.getElementById("context").textContent = caption;
  document.getElementById("matching").textContent = series
    ? "Series matching keeps the same eligible queries across every point in a row for each metric."
    : "Pair matching uses the same eligible queries for all three neighborhoods within each model pair. Eligible queries can differ between pairs.";
  document.getElementById("matrix").classList.toggle("single", view === "14b");
  setPlot("similarity", "fig" + line + "_" + dataset + "_" + curve + (series ? "_series_matched" : ""),
    caption + ". Shared neighbors have higher mean biological similarity, sequence identity and name similarity than either full neighborhood.");
  setPlot("overlap", "fig" + grid + "_" + dataset + "_" + matrix,
    context + ". Jaccard overlap of directed shared edges. All distinct comparisons retain some edges and change others.");
}

controls.addEventListener("change", () => {
  const url = new URL(location.href);
  for (const [key, value] of new FormData(controls)) url.searchParams.set(key, value);
  history.replaceState(null, "", url);
  render();
});
render();
