"use strict";

const $ = id => document.getElementById(id);
const months = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
  "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const shortMonths = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const count = new Intl.NumberFormat("ru");
const decimal = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("ru", { notation: "compact", maximumFractionDigits: 1 });
const svgNS = "http://www.w3.org/2000/svg";
let ranking = [];
let series = [];
let expanded = false;
let requestNumber = 0;

function text(id, value) { $(id).textContent = value; }

function element(name, attributes, content) {
  const node = document.createElementNS(svgNS, name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  if (content !== undefined) node.textContent = content;
  return node;
}

function renderChart() {
  if (!series.length) return;
  const width = $("chart").clientWidth || 360;
  const height = 238;
  const left = 65;
  const right = width - 16;
  const top = 14;
  const bottom = height - 32;
  const maximum = Math.max(1, ...series.map(point => point.passengers));
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 4));
  const step = [1, 2, 2.5, 5, 10].map(n => n * magnitude).find(n => n * 4 >= maximum);
  const x = index => series.length === 1 ? (left + right) / 2 :
    left + index * (right - left) / (series.length - 1);
  const y = value => bottom - value * (bottom - top) / (step * 4);
  const svg = element("svg", { viewBox: `0 0 ${width} ${height}`, "aria-label": "Помесячная динамика" });
  for (let tick = 0; tick <= 4; tick++) {
    const value = tick * step;
    const py = y(value);
    svg.append(element("line", { x1: left, x2: right, y1: py, y2: py, stroke: "#e1e9f6" }),
      element("text", { x: left - 9, y: py + 4, "text-anchor": "end", fill: "#526581", "font-size": 11 }, compact.format(value)));
  }
  const points = series.map((point, i) => `${x(i)},${y(point.passengers)}`).join(" ");
  if (series.length > 1) {
    svg.append(element("polygon", { points: `${left},${bottom} ${points} ${right},${bottom}`, fill: "#e7eeff" }),
      element("polyline", { points, fill: "none", stroke: "#3158d6", "stroke-width": 3,
        "stroke-linejoin": "round" }));
  }
  const labelInterval = Math.max(1, Math.ceil(series.length * 34 / Math.max(1, right - left)));
  series.forEach((point, i) => {
    if (i % labelInterval === 0 || i === series.length - 1 && (i % labelInterval) > 1) {
      svg.append(element("text", { x: x(i), y: height - 10, "text-anchor": "middle", fill: "#526581", "font-size": 11 },
        shortMonths[point.month - 1]));
    }
    const detail = `${months[point.month - 1]} · ${count.format(point.passengers)} пассажиров`;
    const marker = element("circle", { cx: x(i), cy: y(point.passengers), r: 6, fill: "#3158d6",
      stroke: "#fff", "stroke-width": 2, tabindex: 0, class: "chart-point", "aria-label": detail });
    marker.append(element("title", {}, detail));
    ["focus", "pointerenter", "click"].forEach(event => marker.addEventListener(event, () => text("chartDetail", detail)));
    svg.append(marker);
  });
  $("chart").replaceChildren(svg);
}

function renderRanking() {
  const query = $("search").value.trim().toLocaleLowerCase("ru");
  const matching = ranking.map((row, i) => ({ ...row, rank: i + 1 }))
    .filter(row => row.name.toLocaleLowerCase("ru").includes(query));
  const total = ranking.reduce((sum, row) => sum + row.passengers, 0);
  $("rows").replaceChildren();
  if (!matching.length) {
    const cell = $("rows").insertRow().insertCell();
    cell.colSpan = 4;
    cell.textContent = "Аэропорты не найдены";
  }
  (expanded ? matching : matching.slice(0, 10)).forEach(airport => {
    const row = $("rows").insertRow();
    row.insertCell().textContent = airport.rank;
    const link = document.createElement("button");
    link.type = "button";
    link.className = "airport-link";
    link.textContent = airport.name;
    link.addEventListener("click", () => {
      $("airport").value = airport.id;
      refresh();
      $("airport").focus();
    });
    row.insertCell().append(link);
    row.insertCell().textContent = count.format(airport.passengers);
    row.insertCell().textContent = total ? `${decimal.format(100 * airport.passengers / total)}%` : "—";
  });
  $("more").hidden = matching.length <= 10;
  text("more", expanded ? "Свернуть рейтинг" : "Показать весь рейтинг");
}

async function refresh() {
  const current = ++requestNumber;
  const params = new URLSearchParams(new FormData($("filters")));
  text("status", "");
  try {
    const response = await fetch(`/api/report?${params}`);
    const data = await response.json();
    if (current !== requestNumber) return;
    if (!response.ok) throw new Error(data.error);
    $("airport").replaceChildren(new Option("Все аэропорты выборки", "0"),
      ...data.airports.map(airport => new Option(airport.name, airport.id)));
    $("airport").value = params.get("airport");
    const selected = $("airport").selectedOptions[0];
    $("download").href = `/api/export?${params}`;
    text("total", count.format(data.total));
    text("scope", selected.value === "0" ? `${data.airports.length} отчётных строк в выборке` : selected.text);
    text("peak", months[data.peak.month - 1]);
    text("peakValue", `${count.format(data.peak.passengers)} пассажиров`);
    text("change", data.change === null ? "—" : `${data.change > 0 ? "+" : ""}${decimal.format(data.change)}%`);
    text("period", `${shortMonths[Number(params.get("start")) - 1]} – ${shortMonths[Number(params.get("end")) - 1]} ${params.get("year")}`);
    text("chartDetail", "");
    ranking = data.ranking;
    series = data.series;
    renderChart();
    renderRanking();
  } catch (error) {
    if (current === requestNumber) text("status", error.message || "Не удалось загрузить данные");
  }
}

async function initialize() {
  for (const id of ["start", "end"]) {
    $(id).replaceChildren(...months.map((month, i) => new Option(month, i + 1)));
  }
  $("end").value = "12";
  try {
    const response = await fetch("/api/years");
    if (!response.ok) throw new Error("Ошибка загрузки списка годов");
    const { years } = await response.json();
    $("year").replaceChildren(...years.map(year => new Option(year, year)));
  } catch (error) {
    text("status", error.message);
  }
  $("filters").addEventListener("submit", event => event.preventDefault());
  $("filters").addEventListener("change", event => {
    if (event.target.id === "year") $("airport").value = "0";
    if (Number($("start").value) > Number($("end").value)) {
      if (event.target.id === "start") $("end").value = $("start").value;
      else $("start").value = $("end").value;
    }
    refresh();
  });
  $("reset").addEventListener("click", () => {
    $("airport").value = "0";
    $("year").selectedIndex = 0;
    $("start").value = "1";
    $("end").value = "12";
    $("search").value = "";
    expanded = false;
    refresh();
  });
  $("search").addEventListener("input", renderRanking);
  $("more").addEventListener("click", () => { expanded = !expanded; renderRanking(); });
  new ResizeObserver(renderChart).observe($("chart"));
  refresh();
}

initialize();
