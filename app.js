// StudyTrack: data is stored in the browser with localStorage
const $ = id => document.getElementById(id);
const STATUSES = ["Pending", "In Progress", "Completed"];
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
let users = load("st_users", []);
let tasks = load("st_tasks", []);
let current = load("st_session", null); // logged-in email
let editingId = null;

function save() {
  try {
    localStorage.setItem("st_users", JSON.stringify(users));
    localStorage.setItem("st_tasks", JSON.stringify(tasks));
    localStorage.setItem("st_session", JSON.stringify(current));
  } catch { notify("Your browser blocked saving. Data will be lost on reload.", "error"); }
}

function notify(message, type = "success") {
  $("alert").textContent = message;
  $("alert").className = "alert " + type;
  $("alert").hidden = false;
}

// Stops user text from being read as HTML
const esc = text => String(text).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function hash(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
}

const myTasks = () => tasks.filter(t => t.owner === current).sort((a, b) => a.due.localeCompare(b.due));

function show(view) {
  if (!current && view !== "register") view = "login";
  ["login", "register", "dashboard", "tasks", "form"].forEach(v => $(v).hidden = v !== view);
  $("nav").hidden = !current;
  $("alert").hidden = true;
  if (view === "dashboard") renderDashboard();
  if (view === "tasks") renderTasks();
}

function renderDashboard() {
  const mine = myTasks();
  const user = users.find(u => u.email === current);
  $("hello").textContent = `Hello, ${user ? user.name : "student"}!`;
  const counts = [["Total tasks", mine.length],
    ...STATUSES.map(s => [s, mine.filter(t => t.status === s).length])];
  $("stats").innerHTML = counts.map(([label, n]) =>
    `<div class="stat"><span>${label}</span><strong>${n}</strong></div>`).join("");
  const today = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  const next = mine.filter(t => t.status !== "Completed" && t.due >= today).slice(0, 5);
  $("upcoming").innerHTML = next.map(t =>
    `<article class="task-row"><div><h3>${esc(t.title)}</h3><p class="muted">${esc(t.category)} · Due ${t.due}</p></div>
     <span class="pill ${t.priority.toLowerCase()}">${t.priority}</span></article>`).join("")
    || '<div class="empty">No upcoming tasks.</div>';
}

function renderTasks() {
  const f = $("filters").elements;
  const mine = myTasks();
  const chosen = f.category.value;
  const categories = [...new Set(mine.map(t => t.category))];
  f.category.innerHTML = '<option value="">All categories</option>' +
    categories.map(c => `<option>${esc(c)}</option>`).join("");
  f.category.value = categories.includes(chosen) ? chosen : "";
  const found = mine.filter(t =>
    t.title.toLowerCase().includes(f.search.value.trim().toLowerCase()) &&
    ["category", "priority", "status"].every(k => !f[k].value || t[k] === f[k].value));
  $("list").innerHTML = found.length ? `<table>
    <thead><tr><th>Task</th><th>Category</th><th>Due date</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>${found.map(t => `<tr data-id="${t.id}">
      <td><strong>${esc(t.title)}</strong><small>${esc(t.description)}</small></td>
      <td>${esc(t.category)}</td><td>${t.due}</td>
      <td><span class="pill ${t.priority.toLowerCase()}">${t.priority}</span></td>
      <td><select class="status">${STATUSES.map(s => `<option ${s === t.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td class="actions"><button class="link" data-act="edit">Edit</button><button class="link danger" data-act="delete">Delete</button></td>
    </tr>`).join("")}</tbody></table>` : '<div class="empty">No tasks found.</div>';
}

function openForm(task) {
  editingId = task ? task.id : null;
  $("taskForm").reset();
  $("formTitle").textContent = task ? "Edit task" : "Create a task";
  if (task) for (const key of ["title", "description", "category", "due", "priority", "status"])
    $("taskForm").elements[key].value = task[key];
  show("form");
}

document.addEventListener("click", e => {
  const view = e.target.dataset.view;
  if (view) view === "form" ? openForm() : show(view);
});

$("registerForm").onsubmit = async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const email = d.email.trim().toLowerCase();
  if (d.password !== d.confirm) return notify("Passwords do not match.", "error");
  if (users.some(u => u.email === email)) return notify("This email is already registered.", "error");
  users.push({ name: d.name.trim(), email, password: await hash(d.password) });
  current = email;
  save(); e.target.reset(); show("dashboard");
};

$("loginForm").onsubmit = async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  const email = d.email.trim().toLowerCase();
  const password = await hash(d.password);
  if (!users.some(u => u.email === email && u.password === password))
    return notify("Invalid email or password.", "error");
  current = email;
  save(); e.target.reset(); show("dashboard");
};

$("logout").onclick = () => { current = null; save(); $("filters").reset(); show("login"); };

$("taskForm").onsubmit = e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  if (!d.title.trim()) return notify("Enter a task title.", "error");
  const task = { ...d, title: d.title.trim(), category: d.category.trim() || "General",
    id: editingId || String(Date.now()), owner: current };
  tasks = editingId ? tasks.map(t => t.id === editingId ? task : t) : [...tasks, task];
  save(); show("tasks"); notify("Task saved.");
};

$("filters").oninput = renderTasks;
$("filters").onsubmit = e => e.preventDefault();
$("filters").onreset = () => setTimeout(renderTasks);

$("list").onchange = e => {
  if (!e.target.classList.contains("status")) return;
  const id = e.target.closest("tr").dataset.id;
  tasks.find(t => t.id === id).status = e.target.value;
  save(); renderTasks();
};

$("list").onclick = e => {
  const act = e.target.dataset.act;
  if (!act) return;
  const id = e.target.closest("tr").dataset.id;
  if (act === "edit") return openForm(tasks.find(t => t.id === id));
  // Second click confirms the delete
  if (e.target.textContent !== "Confirm delete?") return e.target.textContent = "Confirm delete?";
  tasks = tasks.filter(t => t.id !== id);
  save(); renderTasks(); notify("Task deleted.");
};

show("dashboard");
