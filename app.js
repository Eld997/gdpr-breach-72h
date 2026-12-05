/* =====================================================================
   Μητρώο Παραβιάσεων Δεδομένων · 72 ώρες (άρθ. 33 ΓΚΠΔ)
   Έννοιες της ύλης που χρησιμοποιούνται: DOM, events, έλεγχος φόρμας,
   δυναμικό περιεχόμενο, event delegation, setInterval, localStorage.
   ===================================================================== */

// ---------- 1. Σταθερές ----------
const DEADLINE_HOURS = 72;                       // άρθ. 33(1) ΓΚΠΔ
const HOUR = 60 * 60 * 1000;                     // 1 ώρα σε milliseconds
const STORAGE_KEY = "gdpr-breach-register-v1";   // κλειδί στο localStorage

const TYPE_LABELS = {
  confidentiality: "Εμπιστευτικότητα",
  integrity: "Ακεραιότητα",
  availability: "Διαθεσιμότητα",
};

const STATUS_LABELS = {
  open: "Σε εξέλιξη",
  notified: "Γνωστοποιήθηκε",
  not_required: "Χωρίς γνωστοποίηση",
};

// ---------- 2. Επιλογή στοιχείων του DOM ----------
const form = document.getElementById("breachForm");
const preview = document.getElementById("preview");
const formMessage = document.getElementById("formMessage");
const list = document.getElementById("breachList");
const emptyState = document.getElementById("emptyState");
const counter = document.getElementById("counter");
const searchInput = document.getElementById("search");
const statusFilter = document.getElementById("statusFilter");
const exportBtn = document.getElementById("exportBtn");

// ---------- 3. Κατάσταση εφαρμογής (state) ----------
let breaches = loadBreaches();   // πίνακας με όλα τα περιστατικά

/* =====================================================================
   ΑΠΟΘΗΚΕΥΣΗ (localStorage)
   ===================================================================== */
function loadBreaches() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];   // το localStorage κρατά μόνο strings → JSON.parse
  } catch (err) {
    console.warn("Δεν ήταν δυνατή η ανάγνωση από το localStorage:", err);
    return [];
  }
}

function saveBreaches() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(breaches));
  } catch (err) {
    console.warn("Δεν ήταν δυνατή η αποθήκευση στο localStorage:", err);
  }
}

/* =====================================================================
   ΑΞΙΟΛΟΓΗΣΗ ΣΟΒΑΡΟΤΗΤΑΣ (ENISA, 2013): SE = DPC × EI + CB
   ===================================================================== */
function calcSeverity(dpc, ei, cb) {
  const score = dpc * ei + cb;
  return Math.round(score * 100) / 100;   // στρογγυλοποίηση σε 2 δεκαδικά
}

function severityLevel(score) {
  if (score < 2) return { key: "low", label: "Χαμηλή" };
  if (score < 3) return { key: "medium", label: "Μέτρια" };
  if (score < 4) return { key: "high", label: "Υψηλή" };
  return { key: "veryhigh", label: "Πολύ υψηλή" };
}

function adviceFor(levelKey, role) {
  if (role === "processor") {
    return "Ως εκτελών την επεξεργασία: ενημερώστε τον υπεύθυνο επεξεργασίας αμελλητί (άρθ. 33(2)). Τη γνωστοποίηση στην Αρχή την κάνει ο υπεύθυνος.";
  }
  const advice = {
    low: "Ενδέχεται να μην απαιτείται γνωστοποίηση, εφόσον η παραβίαση δεν ενδέχεται να προκαλέσει κίνδυνο (άρθ. 33(1)). Η καταγραφή και η τεκμηρίωση της απόφασης είναι πάντως υποχρεωτικές (άρθ. 33(5)).",
    medium: "Πιθανός κίνδυνος: γνωστοποίηση στην Αρχή αμελλητί και, αν είναι δυνατό, εντός 72 ωρών (άρθ. 33(1)). Οι πληροφορίες μπορούν να δοθούν σταδιακά (άρθ. 33(4)).",
    high: "Πιθανός υψηλός κίνδυνος: γνωστοποίηση στην Αρχή (άρθ. 33) και ανακοίνωση στα υποκείμενα αμελλητί (άρθ. 34), εκτός αν ισχύει εξαίρεση του άρθ. 34(3).",
    veryhigh: "Πιθανός υψηλός κίνδυνος: γνωστοποίηση στην Αρχή (άρθ. 33) και ανακοίνωση στα υποκείμενα αμελλητί (άρθ. 34), εκτός αν ισχύει εξαίρεση του άρθ. 34(3).",
  };
  return advice[levelKey];
}

// Διαβάζει τα πεδία ENISA από τη φόρμα και επιστρέφει { dpc, ei, cb } ή null αν λείπουν
function readSeverityInputs() {
  const dpc = Number(form.elements.dpc.value);   // .value είναι πάντα string → Number()
  const ei = Number(form.elements.ei.value);
  if (!dpc || !ei) return null;

  const cb =
    Number(form.elements.cbConf.value) +
    Number(form.elements.cbInt.value) +
    Number(form.elements.cbAvail.value) +
    (form.elements.cbMalicious.checked ? 0.5 : 0);

  return { dpc, ei, cb };
}

// Ζωντανή προεπισκόπηση: τρέχει σε κάθε αλλαγή στη φόρμα (event "input")
function updatePreview() {
  const values = readSeverityInputs();
  preview.className = "preview";   // καθαρίζει τις παλιές κλάσεις sev-*

  if (!values) {
    preview.textContent = "Συμπληρώστε DPC και EI για να δείτε τη σοβαρότητα.";
    return;
  }

  const score = calcSeverity(values.dpc, values.ei, values.cb);
  const level = severityLevel(score);
  const role = form.elements.role.value;

  preview.classList.add("sev-" + level.key);
  preview.innerHTML = "";   // ασφαλές: καθαρίζουμε μόνο, δεν εισάγουμε κείμενο χρήστη

  const head = document.createElement("strong");
  head.textContent = `Σοβαρότητα: ${level.label} (SE = ${values.dpc} × ${values.ei} + ${values.cb} = ${score})`;
  const p = document.createElement("p");
  p.style.margin = "6px 0 0";
  p.textContent = adviceFor(level.key, role);

  preview.append(head, p);
}

/* =====================================================================
   ΕΛΕΓΧΟΣ ΦΟΡΜΑΣ (validation)
   ===================================================================== */
function validateForm() {
  const errors = {};   // { πεδίο: "μήνυμα" }

  const title = form.elements.title.value.trim();
  if (title.length < 5) errors.title = "Γράψτε περιγραφή τουλάχιστον 5 χαρακτήρων.";

  const awareValue = form.elements.awareAt.value;
  if (!awareValue) {
    errors.awareAt = "Ο χρόνος γνώσης είναι υποχρεωτικός.";
  } else if (new Date(awareValue).getTime() > Date.now()) {
    errors.awareAt = "Ο χρόνος γνώσης δεν μπορεί να είναι στο μέλλον.";
  }

  const types = form.querySelectorAll('input[name="type"]:checked');
  if (types.length === 0) errors.type = "Επιλέξτε τουλάχιστον ένα είδος παραβίασης.";

  const subjects = Number(form.elements.subjects.value);
  if (!Number.isInteger(subjects) || subjects < 1) {
    errors.subjects = "Δώστε ακέραιο αριθμό, τουλάχιστον 1.";
  }

  if (!form.elements.dpc.value) errors.dpc = "Επιλέξτε κατηγορία δεδομένων.";
  if (!form.elements.ei.value) errors.ei = "Επιλέξτε ευκολία ταυτοποίησης.";

  return errors;
}

function showErrors(errors) {
  // 1. Καθάρισμα παλιών μηνυμάτων
  form.querySelectorAll(".error").forEach((p) => (p.textContent = ""));
  form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));

  // 2. Εμφάνιση νέων
  for (const field in errors) {
    const msg = form.querySelector(`.error[data-for="${field}"]`);
    if (msg) msg.textContent = errors[field];
    const input = form.elements[field];
    if (input && input.classList) input.classList.add("invalid");
  }
}

/* =====================================================================
   ΥΠΟΒΟΛΗ ΦΟΡΜΑΣ
   ===================================================================== */
function handleSubmit(e) {
  e.preventDefault();   // σταματά την αποστολή και την ανανέωση της σελίδας

  const errors = validateForm();
  showErrors(errors);

  if (Object.keys(errors).length > 0) {
    formMessage.textContent = "Διορθώστε τα πεδία με κόκκινο.";
    formMessage.className = "form-message fail";
    return;
  }

  const sev = readSeverityInputs();
  const score = calcSeverity(sev.dpc, sev.ei, sev.cb);

  const breach = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    title: form.elements.title.value.trim(),
    awareAt: new Date(form.elements.awareAt.value).toISOString(),
    role: form.elements.role.value,
    types: Array.from(form.querySelectorAll('input[name="type"]:checked')).map((cb) => cb.value),
    subjects: Number(form.elements.subjects.value),
    severity: { ...sev, score, level: severityLevel(score).key },
    status: "open",
    notifiedAt: null,
    createdAt: new Date().toISOString(),
  };

  breaches.unshift(breach);   // στην αρχή της λίστας
  saveBreaches();
  render();

  form.reset();
  setDefaultAwareTime();
  updatePreview();
  formMessage.textContent = "Το περιστατικό καταχωρίστηκε.";
  formMessage.className = "form-message ok";
}

/* =====================================================================
   ΧΡΟΝΟΣ & ΑΝΤΙΣΤΡΟΦΗ ΜΕΤΡΗΣΗ
   ===================================================================== */
// ms → "47:05:09" (συνολικές ώρες:λεπτά:δευτερόλεπτα)
function formatDuration(ms) {
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleString("el-GR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

// Επιστρέφει κείμενο και κλάση για την αντίστροφη μέτρηση ενός περιστατικού
function countdownInfo(breach, now = Date.now()) {
  const aware = new Date(breach.awareAt).getTime();
  const deadline = aware + DEADLINE_HOURS * HOUR;

  if (breach.status === "notified") {
    const took = new Date(breach.notifiedAt).getTime() - aware;
    const late = took > DEADLINE_HOURS * HOUR;
    return {
      text: `Γνωστοποιήθηκε σε ${formatDuration(took)}${late ? " · εκπρόθεσμα" : ""}`,
      cls: late ? "overdue" : "ok",
      state: "closed",
    };
  }
  if (breach.status === "not_required") {
    return { text: "Δεν απαιτήθηκε γνωστοποίηση", cls: "", state: "closed" };
  }
  if (breach.role === "processor") {
    return { text: `Πέρασαν ${formatDuration(now - aware)} από τη γνώση`, cls: "warn", state: "warn" };
  }

  const left = deadline - now;
  if (left <= 0) return { text: `Εκπρόθεσμο κατά ${formatDuration(left)}`, cls: "overdue", state: "overdue" };
  if (left <= 24 * HOUR) return { text: `Απομένουν ${formatDuration(left)}`, cls: "warn", state: "warn" };
  return { text: `Απομένουν ${formatDuration(left)}`, cls: "ok", state: "ok" };
}

/* =====================================================================
   ΕΜΦΑΝΙΣΗ ΜΗΤΡΩΟΥ (δυναμικό περιεχόμενο)
   ===================================================================== */
// Μικρή βοηθητική συνάρτηση: δημιουργεί στοιχείο με κλάση και ΚΕΙΜΕΝΟ (textContent → όχι XSS)
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, extraClass = "") {
  const b = el("button", `btn small ${extraClass}`.trim(), label);
  b.type = "button";
  b.dataset.action = action;   // → data-action="..." (το διαβάζει το event delegation)
  return b;
}

function breachCard(b) {
  const info = countdownInfo(b);
  const level = severityLevel(b.severity.score);

  const li = el("li", `breach state-${info.state}`);
  li.dataset.id = b.id;

  // Τίτλος + badge σοβαρότητας
  const top = el("div", "breach-top");
  top.append(el("h3", "breach-title", b.title), el("span", `badge sev-${level.key}`, level.label));

  // Μεταδεδομένα
  const types = b.types.map((t) => TYPE_LABELS[t]).join(", ");
  const role = b.role === "processor" ? "Εκτελών" : "Υπεύθυνος";
  const meta = el("p", "meta",
    `Γνώση: ${formatDate(b.awareAt)} · ${role} · ${types} · ~${b.subjects} υποκείμενα · SE ${b.severity.score} · ${STATUS_LABELS[b.status]}`);

  // Αντίστροφη μέτρηση (ενημερώνεται κάθε δευτερόλεπτο από την tick())
  const cd = el("div", `countdown ${info.cls}`, info.text);
  cd.dataset.countdown = b.id;

  li.append(top, meta, cd);

  // Οδηγία ή σημείωση για εκπρόθεσμη γνωστοποίηση
  if (b.status === "open") {
    li.append(el("p", "advice", adviceFor(b.severity.level, b.role)));
  } else if (info.cls === "overdue") {
    li.append(el("p", "advice", "Η γνωστοποίηση έγινε μετά τις 72 ώρες: πρέπει να συνοδεύεται από τους λόγους της καθυστέρησης (άρθ. 33(1))."));
  }

  // Κουμπιά ενεργειών
  const actions = el("div", "actions");
  if (b.status === "open") {
    const notifyLabel = b.role === "processor" ? "Ενημερώθηκε ο υπεύθυνος" : "Γνωστοποιήθηκε στην Αρχή";
    actions.append(button(notifyLabel, "notify"), button("Δεν απαιτείται γνωστοποίηση", "not-required"));
  } else {
    actions.append(button("Επαναφορά σε εξέλιξη", "reopen"));
  }
  actions.append(button("Διαγραφή", "delete", "danger"));
  li.append(actions);

  return li;
}

function render() {
  const query = searchInput.value.trim().toLowerCase();
  const status = statusFilter.value;

  // filter: νέος πίνακας μόνο με όσα ταιριάζουν
  const visible = breaches.filter((b) => {
    const matchesText = b.title.toLowerCase().includes(query);
    const matchesStatus = status === "all" || b.status === status;
    return matchesText && matchesStatus;
  });

  list.innerHTML = "";   // 1. καθάρισμα
  visible.forEach((b) => list.appendChild(breachCard(b)));   // 2. ένα <li> ανά περιστατικό

  emptyState.hidden = visible.length > 0;
  const open = breaches.filter((b) => b.status === "open").length;
  counter.textContent = `${visible.length} από ${breaches.length} περιστατικά · ${open} σε εξέλιξη`;
}

// Ενημερώνει ΜΟΝΟ τα κείμενα των αντίστροφων μετρήσεων (δεν ξαναχτίζει τη λίστα)
function tick() {
  const now = Date.now();
  list.querySelectorAll("[data-countdown]").forEach((node) => {
    const b = breaches.find((x) => x.id === node.dataset.countdown);
    if (!b) return;
    const info = countdownInfo(b, now);
    node.textContent = info.text;
    node.className = `countdown ${info.cls}`;
    const card = node.closest(".breach");
    card.className = `breach state-${info.state}`;
  });
}

/* =====================================================================
   ΕΝΕΡΓΕΙΕΣ ΣΤΟ ΜΗΤΡΩΟ (event delegation: ένας listener για όλη τη λίστα)
   ===================================================================== */
function handleListClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;   // το κλικ δεν ήταν σε κουμπί ενέργειας

  const id = btn.closest(".breach").dataset.id;
  const breach = breaches.find((b) => b.id === id);
  if (!breach) return;

  switch (btn.dataset.action) {
    case "notify":
      breach.status = "notified";
      breach.notifiedAt = new Date().toISOString();
      break;
    case "not-required":
      breach.status = "not_required";
      break;
    case "reopen":
      breach.status = "open";
      breach.notifiedAt = null;
      break;
    case "delete":
      // Επιβεβαίωση σε δύο κλικ, χωρίς αναδυόμενο παράθυρο confirm()
      if (btn.dataset.confirm !== "1") {
        btn.dataset.confirm = "1";
        btn.textContent = "Σίγουρα; Πατήστε ξανά";
        btn.classList.add("confirm");
        setTimeout(() => {
          if (btn.isConnected) {
            btn.dataset.confirm = "";
            btn.textContent = "Διαγραφή";
            btn.classList.remove("confirm");
          }
        }, 3000);
        return;
      }
      breaches = breaches.filter((b) => b.id !== id);
      break;
  }

  saveBreaches();
  render();
}

/* =====================================================================
   ΕΞΑΓΩΓΗ ΜΗΤΡΩΟΥ σε αρχείο JSON
   ===================================================================== */
function exportJSON() {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), breaches }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `mitroo-paraviaseon-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* =====================================================================
   ΕΚΚΙΝΗΣΗ
   ===================================================================== */
// Βάζει ως προεπιλογή την τρέχουσα ώρα, στη μορφή που θέλει το datetime-local: "YYYY-MM-DDTHH:MM"
function setDefaultAwareTime() {
  const now = new Date();
  now.setSeconds(0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  form.elements.awareAt.value = local.toISOString().slice(0, 16);
}

form.addEventListener("submit", handleSubmit);
form.addEventListener("input", updatePreview);   // bubbling: ένας listener για όλα τα πεδία
form.addEventListener("change", updatePreview);
list.addEventListener("click", handleListClick);
searchInput.addEventListener("input", render);
statusFilter.addEventListener("change", render);
exportBtn.addEventListener("click", exportJSON);

setDefaultAwareTime();
updatePreview();
render();
setInterval(tick, 1000);   // αντίστροφη μέτρηση κάθε 1 δευτερόλεπτο
