const $ = (q) => document.querySelector(q);
const main = $("#main");
const sub = $("#sub");
const live = $("#live");
const paper = $("#paper");
const display = $("#display");
const keys = [...document.querySelectorAll(".key")];
const root = document.documentElement;
const clearBtn = $("#clearTape");
const themeBtn = $("#themeBtn");
const themeLabel = $("#themeLabel");

const OPS = "+-*/";
const SYM = { "+": "+", "-": "−", "*": "×", "/": "÷" };
const MAX_DIGITS = 15;

let expr = "";          // raw expression, e.g. "12*8-3"
let justEvaluated = false;

/* ---------- Helpers ---------- */
const isOp = (c) => OPS.includes(c);
const lastNumber = () => expr.match(/[\d.]*$/)[0];

function addCommas(num) {
  const [int, dec] = num.split(".");
  const out = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return dec === undefined ? out : `${out}.${dec}`;
}

function toStr(v) {
  let s = String(v);
  if (s.includes("e")) s = v.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

// split "12*-3" into display parts: numbers, operators and a unary minus
function parts(s) {
  const out = [];
  s.split(/([+\-*/])/).forEach((p, i, arr) => {
    if (i % 2) out.push(arr[i - 1] === "" ? { t: "−", n: true } : { t: SYM[p], o: true });
    else if (p !== "") out.push({ t: addCommas(p), n: true });
  });
  return out;
}

const pretty = (s) => parts(s).map((p) => (p.o ? ` ${p.t} ` : p.t)).join("");

/* ---------- Math (no eval) ---------- */
function evaluate(s) {
  s = s.replace(/[+\-*/]+$/, "");
  const t = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const unary = c === "-" && (t.length === 0 || typeof t[t.length - 1] === "string");
    if (/[\d.]/.test(c) || unary) {
      let j = i + 1;
      while (j < s.length && /[\d.]/.test(s[j])) j++;
      const n = parseFloat(s.slice(i, j));
      if (Number.isNaN(n)) return null;
      t.push(n);
      i = j;
    } else {
      t.push(c);
      i++;
    }
  }
  if (t.length < 3) return null; // needs at least "a op b"

  // × and ÷ first, then add everything up
  const vals = [t[0]];
  for (let k = 1; k < t.length; k += 2) {
    const op = t[k];
    const n = t[k + 1];
    if (op === "*") vals[vals.length - 1] *= n;
    else if (op === "/") {
      if (n === 0) return { error: "Can't divide by 0" };
      vals[vals.length - 1] /= n;
    } else vals.push(op === "+" ? n : -n);
  }

  const v = parseFloat(vals.reduce((a, b) => a + b, 0).toPrecision(12));
  if (!Number.isFinite(v) || Math.abs(v) >= 1e15) return { error: "Number too big" };
  return { value: Math.abs(v) < 1e-10 ? 0 : v };
}

/* ---------- Input ---------- */
function press(k) {
  if (justEvaluated && /[\d.]/.test(k)) expr = "";
  justEvaluated = false;
  const num = lastNumber();
  let grew = false;

  if (/\d/.test(k)) {
    if (num.replace(".", "").length >= MAX_DIGITS) return shake();
    if (num === "0") expr = expr.slice(0, -1);
    expr += k;
    grew = true;
  } else if (k === ".") {
    if (num.includes(".")) return shake();
    expr += num === "" ? "0." : ".";
    grew = true;
  } else if (isOp(k)) {
    const last = expr.at(-1);
    if (expr === "" || expr === "-") {
      expr = k === "-" ? "-" : expr;
    } else if (isOp(last)) {
      // allow 5 × −3, otherwise swap the operator
      if (k === "-" && (last === "*" || last === "/")) expr += "-";
      else expr = expr.replace(/[+\-*/]+$/, "") + k;
    } else {
      expr += k;
    }
    grew = true;
  } else if (k === "%") {
    if (!num || num === ".") return shake();
    expr = expr.slice(0, -num.length) + toStr(parseFloat((parseFloat(num) / 100).toPrecision(12)));
  } else if (k === "back") {
    expr = expr.slice(0, -1);
  } else if (k === "clear") {
    expr = "";
  } else if (k === "=") {
    return equals();
  }

  render(grew);
}

function equals() {
  const r = evaluate(expr);
  if (!r) return shake();
  if (r.error) {
    sub.textContent = r.error;
    sub.classList.add("error");
    live.textContent = r.error;
    return shake();
  }

  const result = toStr(r.value);
  const q = pretty(expr.replace(/[+\-*/]+$/, ""));
  print(q, addCommas(result));
  sub.classList.remove("error");
  sub.textContent = `${q} =`;
  live.textContent = `Result ${result}`;
  roll(addCommas(result));
  expr = result;
  justEvaluated = true;
  highlightOp();
}

/* ---------- Rendering ---------- */
function render(grew) {
  const list = parts(expr);
  main.innerHTML = "";
  if (!list.length) main.textContent = "0";

  list.forEach((p, i) => {
    const isLast = i === list.length - 1;
    if (p.o) {
      const s = document.createElement("span");
      s.className = "o" + (isLast && grew ? " pop" : "");
      s.textContent = p.t;
      main.append(s);
    } else {
      [...p.t].forEach((ch, j) => {
        const s = document.createElement("span");
        if (isLast && grew && j === p.t.length - 1) s.className = "pop";
        s.textContent = ch;
        main.append(s);
      });
    }
  });

  // live preview of the answer while typing
  const r = evaluate(expr);
  sub.classList.remove("error");
  sub.textContent = r && !r.error ? `= ${addCommas(toStr(r.value))}` : "";
  main.classList.remove("rolled");
  fit();
  highlightOp();
}

// result digits spin like an odometer, right to left
function roll(text) {
  main.classList.remove("rolled");
  main.innerHTML = "";
  const chars = [...text];
  const n = chars.length - 1;
  chars.forEach((ch, i) => {
    if (/\d/.test(ch)) {
      const wrap = document.createElement("span");
      wrap.className = "roll";
      const strip = document.createElement("span");
      strip.className = "strip";
      strip.style.setProperty("--d", ch);
      strip.style.transitionDelay = `${(n - i) * 45}ms`;
      for (let k = 0; k < 20; k++) {
        const d = document.createElement("span");
        d.textContent = k % 10;
        strip.append(d);
      }
      wrap.append(strip);
      main.append(wrap);
    } else {
      const s = document.createElement("span");
      s.textContent = ch;
      main.append(s);
    }
  });
  fit();
  requestAnimationFrame(() => requestAnimationFrame(() => main.classList.add("rolled")));
}

// shrink the big number so it always fits
function fit() {
  let size = 56;
  main.style.fontSize = `${size}px`;
  while (main.scrollWidth > main.clientWidth && size > 24) {
    size -= 2;
    main.style.fontSize = `${size}px`;
  }
}

function highlightOp() {
  const last = justEvaluated ? "" : expr.at(-1);
  keys.forEach((b) => b.classList.toggle("active", b.classList.contains("op") && b.dataset.key === last));
}

/* ---------- Receipt printer ---------- */
function print(question, answer) {
  const row = document.createElement("div");
  row.className = "row";
  const q = document.createElement("span");
  q.className = "q";
  q.textContent = question;
  const a = document.createElement("b");
  a.textContent = `= ${answer}`;
  row.append(q, a);
  paper.append(row);

  // paper feeds out of the slot in small printer steps
  const feed = [{ transform: `translateY(${row.offsetHeight}px)` }, { transform: "translateY(0)" }];
  paper.animate(feed, { duration: 480, easing: "steps(7)" });
  while (paper.children.length > 6) paper.firstElementChild.remove();
  clearBtn.disabled = false;
}

// tear the tape off: it lifts, tilts and fades away
function clearTape() {
  if (!paper.children.length) return;
  clearBtn.disabled = true;
  paper.animate(
    [
      { transform: "translateY(0) rotate(0)", opacity: 1 },
      { transform: "translateY(-70%) rotate(-4deg)", opacity: 0 },
    ],
    { duration: 450, easing: "cubic-bezier(.5, 0, .75, 0)" }
  ).onfinish = () => {
    paper.replaceChildren();
    live.textContent = "History cleared";
  };
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  root.dataset.theme = theme;
  const next = theme === "dark" ? "light" : "dark";
  themeLabel.textContent = next === "light" ? "Light" : "Dark";
  themeBtn.setAttribute("aria-label", `Switch to ${next} theme`);
}

function toggleTheme() {
  const next = root.dataset.theme === "dark" ? "light" : "dark";
  root.classList.add("theming");
  applyTheme(next);
  localStorage.setItem("calc-theme", next);
  setTimeout(() => root.classList.remove("theming"), 450);
}

function shake() {
  display.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-8px)" },
      { transform: "translateX(7px)" },
      { transform: "translateX(-4px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 320 }
  );
}

/* ---------- Events ---------- */
keys.forEach((btn) => {
  btn.addEventListener("click", () => press(btn.dataset.key));
  btn.addEventListener("pointerdown", (e) => {
    const r = btn.getBoundingClientRect();
    const dot = document.createElement("span");
    dot.className = "ripple";
    dot.style.left = `${(e.clientX - r.left) / scale}px`;
    dot.style.top = `${(e.clientY - r.top) / scale}px`;
    btn.append(dot);
    dot.addEventListener("animationend", () => dot.remove());
  });
});

/* ---------- Fit to screen (no scrolling) ---------- */
const wrap = $(".wrap");
let scale = 1;

function fitPage() {
  wrap.style.transform = "";
  scale = Math.min(1, innerHeight / wrap.offsetHeight, innerWidth / wrap.offsetWidth);
  if (scale < 1) wrap.style.transform = `scale(${scale})`;
}

fitPage();
addEventListener("resize", fitPage);
document.fonts.ready.then(fitPage);

clearBtn.addEventListener("click", clearTape);
themeBtn.addEventListener("click", toggleTheme);
applyTheme(root.dataset.theme);

const KEYMAP = { Enter: "=", "=": "=", Backspace: "back", Escape: "clear", Delete: "clear", x: "*", X: "*", ",": "." };

addEventListener("keydown", (e) => {
  if (e.target.closest(".tool")) return; // let Enter/Space work on the page buttons
  const k = KEYMAP[e.key] || e.key;
  const btn = keys.find((b) => b.dataset.key === k);
  if (!btn) return;
  e.preventDefault();
  btn.classList.add("pressed");
  setTimeout(() => btn.classList.remove("pressed"), 110);
  press(k);
});
