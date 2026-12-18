const defaults = ["d", "f", "j", "k"];
const positions = ["Left", "Inner left", "Inner right", "Right"];
const arrows = { ArrowLeft: "←", ArrowUp: "↑", ArrowDown: "↓", ArrowRight: "→" };
const storageKey = "sp-side-b-keys";

function valid(key) {
  return typeof key === "string" && (Object.hasOwn(arrows, key) ||
    (/^[\p{L}\p{N}\p{P}\p{S}]$/u.test(key) && key.toLowerCase() === key));
}

export function sideBKeys(find) {
  const edit = find("#remap"), reset = find("#reset-keys"), hint = find("#binding-hint");
  let layout = [...defaults], editing = false, target = -1;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.length === 4 && saved.every(valid) &&
        new Set(saved).size === 4) layout = saved;
  } catch {}
  const labels = () => layout.map(key => arrows[key] || key.toUpperCase());
  function render(message = "") {
    edit.textContent = editing ? "Done" : "Edit keys";
    edit.setAttribute("aria-pressed", String(editing));
    reset.hidden = !editing;
    hint.textContent = editing ? message || (target < 0
      ? "Select a pad, then press a key."
      : "Lane " + (target + 1) + " · Press a key or Esc to cancel.") : "";
    labels().forEach((label, i) => {
      const button = find("#check" + i), pad = find("#lane" + i);
      button.textContent = pad.textContent = pad.dataset.key = label;
      pad.setAttribute("aria-label", positions[i] + " lane " + layout[i]);
      button.setAttribute("aria-label", editing ? "Change lane " + (i + 1) + ", " + label : "Try " + label);
      button.dataset.listening = String(target === i);
    });
  }
  function done() {
    editing = false;
    target = -1;
    render();
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(layout)); } catch {}
    target = -1;
    render();
  }
  edit.onclick = () => {
    if (editing) return done();
    editing = true;
    render();
  };
  reset.onclick = () => { layout = [...defaults]; save(); };
  render();
  return {
    labels, done,
    select(i) {
      if (!editing) return false;
      target = target === i ? -1 : i;
      render();
      return true;
    },
    capture(e) {
      if (!editing) return false;
      if (e.key === "Escape") {
        e.preventDefault();
        if (target < 0) done();
        else { target = -1; render(); }
        return true;
      }
      if (target < 0) return true;
      if (e.key === "Tab") { target = -1; render(); return true; }
      e.preventDefault();
      if (e.repeat) return true;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!valid(key) || e.shiftKey) {
        render("Use a single key or arrow. Space pauses.");
        return true;
      }
      const other = layout.indexOf(key);
      if (other !== -1) layout[other] = layout[target];
      layout[target] = key;
      save();
      return true;
    },
    lane(e) {
      const key = e.key?.length === 1 ? e.key.toLowerCase() : e.key;
      return layout.indexOf(key);
    },
  };
}
