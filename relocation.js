"use strict";
const $ = (id) => document.getElementById(id);
const MAX = 1048576;
let samples = [],
  working = null,
  model = null,
  result = null,
  documentInfo = null,
  edited = false,
  revision = 0,
  pendingFile = 0;
const encoder = new TextEncoder();
function tell(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
  $("status").scrollTop = 0;
  const active = document.activeElement;
  if (active?.closest?.("main") && active.matches(":focus-visible"))
    active.scrollIntoView({ block: "nearest" });
}
function bytesTo64(bytes) {
  let text = "";
  for (let p = 0; p < bytes.length; p += 16384)
    text += String.fromCharCode(...bytes.subarray(p, p + 16384));
  return btoa(text);
}
function from64(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function unhex(text) {
  const clean = text.replace(/\s/g, "");
  if (clean.length > 2 * MAX || clean.length % 2 || !/^[0-9a-f]*$/i.test(clean))
    throw Error("Use complete hexadecimal byte pairs, up to 1 MiB.");
  return Uint8Array.from(clean.match(/../g) || [], (s) => parseInt(s, 16));
}
async function fileBytes(file, limit = MAX) {
  if (file.size > limit || !file.size)
    throw Error("Input exceeds its allowed size or is empty.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (data.length > limit) throw Error("Input exceeds its allowed size.");
  return data;
}
async function api(path, body) {
  if (window.ReclayTransport?.enabled)
    return window.ReclayTransport.request(path, body);
  const response = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const answer = await response.json();
  if (!response.ok) throw Error(answer.error || "Operation failed.");
  return answer;
}
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function invalidatePreview() {
  revision++;
  result = null;
  $("result").hidden = true;
  $("download").disabled = true;
  $("receipt").disabled = true;
}
function allowReplacement() {
  if (!edited || window.confirm("Replace the current draft and its preview?")) return true;
  tell("The current draft and preview were kept.");
  return false;
}
function invalidateDocument() {
  edited = false;
  invalidatePreview();
  documentInfo = null;
  $("payload").disabled = true;
  $("encoding").disabled = true;
  $("restore-payload").disabled = true;
  $("preview").disabled = true;
  $("terminator").disabled = true;
  $("payload-size").textContent = "";
  $("guard").textContent =
    "Inspect the current file and marked span before editing.";
}
function invalidateModel() {
  invalidateDocument();
  model = null;
  $("models").replaceChildren();
  $("save-model").disabled = true;
  $("export").disabled = true;
  $("graph").replaceChildren(
    node("p", "Learned addresses appear after selecting a model."),
  );
  $("model-status").textContent = "Observations changed. Learn again.";
}
function coordinates() {
  const start = Number($("start").value),
    end = Number($("end").value);
  if (
    !working ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    $("start").value === "" ||
    $("end").value === "" ||
    end < start ||
    end > working.bytes.length
  )
    throw Error("Mark a valid span inside the working file.");
  return { start, end };
}
function body() {
  if (!model) throw Error("Choose a model first.");
  return { model, data: bytesTo64(working.bytes), ...coordinates() };
}
function renderSamples() {
  $("files").replaceChildren();
  $("count").textContent = samples.length + " files";
  $("infer").disabled = samples.length < 2;
  samples.forEach((s, index) => {
    const row = node("div", undefined, "observation");
    const remove = node("button", "×", "remove");
    remove.setAttribute("aria-label", "Remove " + s.name);
    remove.onclick = () => {
      samples.splice(index, 1);
      invalidateModel();
      renderSamples();
    };
    row.append(
      remove,
      node("div", s.name + " · " + s.bytes.length + " bytes", "file-title"),
    );
    const controls = node("div", undefined, "spans");
    ["start", "end"].forEach((key) => {
      const label = node("label", key === "start" ? "Start" : "End");
      const input = node("input");
      input.type = "number";
      input.min = 0;
      input.max = s.bytes.length;
      input.step = 1;
      input.value = s[key];
      input.setAttribute("aria-label", s.name + " " + key);
      input.oninput = () => {
        s[key] = Number(input.value);
        invalidateModel();
      };
      label.append(input);
      controls.append(label);
    });
    row.append(controls);
    $("files").append(row);
  });
}
function setWorking(s) {
  invalidateDocument();
  working = s;
  $("working-name").textContent = s.name;
  $("start").value = s.start;
  $("end").value = s.end;
  $("inspect").disabled = !model;
}
function renderGraph(doc) {
  $("graph").replaceChildren();
  const fields = doc.fields || [];
  if (!fields.length)
    $("graph").append(node("p", "No observed dependent fields."));
  fields.forEach((f) => {
    const n = node("div", undefined, "edge");
    const site = f.site === undefined ? f.offset : f.site;
    n.append(
      node("span", "@" + site),
      node("span", "→", "arrow"),
      node(
        "strong",
        f.kind === "spanLength" ? "marked span length" : "address " + f.value,
      ),
      node("div", f.width + " bytes · " + f.endian + " · stored " + f.value),
    );
    $("graph").append(n);
  });
}
async function inspect() {
  // Only a changed model, span or working file retires this document.
  // Refreshing its evidence must not replace a draft with the example.
  const request = body();
  const rev = ++revision;
  const refresh = documentInfo !== null;
  tell("Checking the file envelope and every learned field…");
  const doc = await api("/api/relocation/inspect", request);
  if (rev !== revision) return;
  documentInfo = doc;
  renderGraph(doc);
  $("guard").textContent =
    "Guard matched. " +
    (doc.fields || []).length +
    " observed relationships. All other envelope bytes are preserved. Unobserved dependencies remain possible.";
  if (refresh) {
    tell("Same model, file and span checked. Your current draft is unchanged.");
    return;
  }
  $("encoding").value = "hex";
  const exampleReplacement =
    working.exampleReplacement &&
    request.start === working.start &&
    request.end === working.end
      ? working.exampleReplacement
      : null;
  $("payload").value = exampleReplacement
    ? hex(exampleReplacement)
    : doc.payloadHex || hex(working.bytes.subarray(request.start, request.end));
  $("terminator").checked = false;
  $("payload").disabled = false;
  $("encoding").disabled = false;
  $("restore-payload").disabled = false;
  $("preview").disabled = false;
  $("terminator").disabled = true;
  updatePayloadSize();
  tell(
    exampleReplacement
      ? "The working file fits. A shorter independently produced title is ready; preview its pointer rewrites."
      : "The working file fits this interpretation. Draft an edit to preview its byte rewrites.",
  );
}
function selectModel(m) {
  if (model?.id !== m.id) invalidateDocument();
  model = m;
  $("save-model").disabled = false;
  $("export").disabled = false;
  $("inspect").disabled = !working;
  for (const button of $("models").children)
    button.setAttribute("aria-pressed", String(button.dataset.model === m.id));
  $("evidence").textContent = JSON.stringify(m, null, 2);
  if (working) inspect().catch((e) => tell(e.message, true));
}
function renderModels(answer) {
  $("models").replaceChildren();
  const models = answer.models || [];
  $("model-status").textContent =
    models.length +
    " surviving model" +
    (models.length === 1 ? "" : "s") +
    ". " +
    (answer.truncated
      ? "Search limit reached; alternatives may be missing."
      : "Selection remains an assumption within the declared search family.");
  $("evidence").textContent = JSON.stringify(answer, null, 2);
  models.forEach((m, i) => {
    const b = node("button", undefined, "candidate");
    b.dataset.model = m.id;
    b.setAttribute("aria-pressed", String(m.id === model?.id));
    b.append(
      node("strong", "Interpretation " + (i + 1)),
      node(
        "span",
        m.id.slice(0, 12) +
          " · " +
          (m.fields || []).length +
          " relationships · alignment " +
          m.alignment,
      ),
    );
    b.onclick = () => {
      if (model?.id === m.id || allowReplacement()) selectModel(m);
    };
    $("models").append(b);
  });
  if (models.length === 1 && !answer.truncated) selectModel(models[0]);
}
function payload(mode = $("encoding").value) {
  if (!documentInfo) throw Error("Inspect the current file before editing.");
  const value = $("payload").value;
  if (mode === "hex") return unhex(value);
  if (/[\uD800-\uDFFF]/u.test(value))
    throw Error("Complete the Unicode character before converting this text.");
  const zero = $("terminator").checked;
  if (value.length + Number(zero) > MAX) throw Error("Replacement exceeds 1 MiB.");
  const out = encoder.encode(zero ? value + "\0" : value);
  if (out.length > MAX) throw Error("Replacement exceeds 1 MiB.");
  return out;
}
function asText(bytes) {
  const zero = bytes.at(-1) === 0;
  const body = zero ? bytes.subarray(0, -1) : bytes;
  // HTML textarea values normalize CR/CRLF, even without a user edit.
  if (body.includes(13) || body.includes(0))
    throw Error("Carriage returns or embedded zero bytes need hexadecimal editing.");
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    return { value: decoder.decode(body), zero };
  } catch {
    throw Error("These bytes are not valid UTF-8. Keep hexadecimal editing.");
  }
}
function updatePayloadSize() {
  try {
    const size = payload().length;
    const originalSize = coordinates().end - coordinates().start;
    const delta = size - originalSize;
    $("payload-size").textContent = `${originalSize} → ${size} span bytes · ${delta > 0 ? "+" : ""}${delta} before alignment`;
  } catch (e) {
    $("payload-size").textContent = e.message;
  }
}
function download(name, bytes, type = "application/octet-stream") {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = node("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function safe(task) {
  return () =>
    Promise.resolve()
      .then(task)
      .catch((e) => tell(e.message, true));
}
function importFiles(id, apply) {
  const input = $(id);
  input.onchange = safe(async () => {
    const files = Array.from(input.files);
    input.value = "";
    if (!files.length) return;
    const request = ++pendingFile;
    const rev = revision;
    const current = () => request === pendingFile && rev === revision;
    try {
      await apply(files, current);
    } catch (error) {
      if (current()) throw error;
    }
  });
}
importFiles("observations", async (files, current) => {
  if (samples.length + files.length > 8) throw Error("At most 8 observations.");
  const incoming = [];
  for (const f of files)
    incoming.push({
      name: f.name,
      bytes: await fileBytes(f),
      start: 0,
      end: f.size,
    });
  if (
    [...samples, ...incoming].reduce((n, s) => n + s.bytes.length, 0) >
    4 * MAX
  )
    throw Error("Corpus exceeds 4 MiB.");
  if (!current() || !allowReplacement()) return;
  invalidateModel();
  samples.push(...incoming);
  renderSamples();
  tell("Mark the same changing span in every observation.");
});
importFiles("working", async ([file], current) => {
  const bytes = await fileBytes(file);
  if (!current()) return;
  if (working && working.bytes.length === bytes.length &&
      bytes.every((value, i) => value === working.bytes[i])) {
    working.name = file.name;
    $("working-name").textContent = file.name;
    tell("Same working bytes. Span and draft are unchanged.");
    return;
  }
  if (!allowReplacement()) return;
  setWorking({ name: file.name, bytes, start: 0, end: bytes.length });
  tell("Mark the working span and inspect it.");
});
$("example").onclick = safe(async () => {
  const ticket = ++pendingFile;
  const rev = revision;
  let answer;
  try {
    answer = await api("/api/relocation-examples");
  } catch (error) {
    if (ticket === pendingFile && rev === revision) throw error;
    return;
  }
  if (ticket !== pendingFile || rev !== revision || !allowReplacement()) return;
  invalidateModel();
  samples = answer.samples.map((s) => ({ ...s, bytes: from64(s.data) }));
  renderSamples();
  setWorking({
    ...answer.working,
    bytes: from64(answer.working.data),
    exampleReplacement: from64(answer.replacement.data),
  });
  $("description").textContent = answer.description;
  tell(
    "Loaded independent TIFF observations and a withheld working file. Learn their relationships.",
  );
});
$("infer").onclick = safe(async () => {
  const rev = ++revision;
  $("infer").disabled = true;
  try {
    tell("Searching integer interpretations, alignment and envelope coverage…");
    const answer = await api("/api/relocation/infer", {
      samples: samples.map((s) => ({
        data: bytesTo64(s.bytes),
        start: s.start,
        end: s.end,
      })),
    });
    if (rev !== revision) return;
    if (!answer.models?.some((candidate) => candidate.id === model?.id)) {
      if (!allowReplacement()) return;
      invalidateModel();
    }
    renderModels(answer);
    if (!(answer.models || []).length)
      tell("No supported model explains every changing envelope byte.", true);
    else
      tell(
        "Inference finished. Inspect the selected interpretation before rebuilding.",
      );
  } finally {
    $("infer").disabled = samples.length < 2;
  }
});
$("inspect").onclick = safe(inspect);
$("restore-payload").onclick = () => {
  if (!documentInfo) return;
  const { start, end } = coordinates();
  invalidatePreview();
  edited = false;
  $("encoding").value = "hex";
  $("payload").value = hex(working.bytes.subarray(start, end));
  $("terminator").checked = false;
  $("terminator").disabled = true;
  updatePayloadSize();
  tell("Current span restored from the working file. Preview again to check the result; the original file is untouched.");
};
["start", "end"].forEach((id) => ($(id).oninput = invalidateDocument));
$("payload").oninput = () => {
  invalidatePreview();
  edited = true;
  updatePayloadSize();
};
$("terminator").onchange = () => {
  invalidatePreview();
  edited = true;
  updatePayloadSize();
};
$("encoding").onchange = () => {
  const text = $("encoding").value === "text";
  const previous = text ? "hex" : "text";
  try {
    const bytes = payload(previous);
    const { value, zero } = text ? asText(bytes) : { value: hex(bytes), zero: false };
    $("payload").value = value;
    $("terminator").checked = zero;
    $("terminator").disabled = !text;
    updatePayloadSize();
    tell("View changed. All " + bytes.length + " replacement bytes are unchanged.");
  } catch (e) {
    $("encoding").value = previous;
    tell(e.message, true);
  }
};
$("preview").onclick = safe(async () => {
  const replacement = bytesTo64(payload());
  const rev = ++revision;
  const request = { ...body(), replacement };
  tell("Rebuilding a separate file and checking the result…");
  const answer = await api("/api/relocation/resize", request);
  if (rev !== revision) return;
  result = { bytes: from64(answer.data), changes: answer.changes };
  $("result").hidden = false;
  $("download").disabled = false;
  $("receipt").disabled = false;
  const changes = answer.changes;
  $("delta").textContent =
    working.bytes.length + " → " + result.bytes.length + " bytes";
  $("rewrites").replaceChildren();
  const rewrites = changes.changes.filter(c => c.site !== c.newSite || c.before !== c.after);
  for (const c of rewrites)
    $("rewrites").append(
      node(
        "div",
        c.kind +
          " @" +
          c.site +
          " → @" +
          c.newSite +
          " : " +
          c.before +
          " → " +
          c.after,
        "rewrite",
      ),
    );
  if (!rewrites.length)
    $("rewrites").append(node("p", "No integer rewrites required."));
  if (document.activeElement === $("preview")) $("rewrite-title").focus();
  tell(
    "Preview ready. Download a copy and its receipt, then check the file in an independent reader.",
  );
});
$("download").onclick = () => {
  if (result)
    download(working.name.replace(/(\.[^.]*)?$/, "-edited$1"), result.bytes);
};
$("receipt").onclick = () => {
  if (result)
    download("relocation-receipt.json", JSON.stringify(result.changes, null, 2) + "\n", "application/json");
};
$("save-model").onclick = () => {
  if (model)
    download(
      "relocation-model.json",
      JSON.stringify(model, null, 2) + "\n",
      "application/json",
    );
};
$("export").onclick = safe(async () => {
  if (!model) return;
  const rev = revision;
  const answer = await api("/api/relocation/export", { model });
  if (rev !== revision) return;
  download(answer.filename, answer.source, "text/x-python");
  tell(
    "Standalone editor downloaded. Run its --help for inspect, rebuild and replay commands.",
  );
});
importFiles("model-upload", async ([file], current) => {
  const bytes = await fileBytes(file, 3 * MAX);
  if (!current()) return;
  const obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  // Validate before replacing the current workspace. Export validates numeric
  // model data without executing code or depending on the current working file.
  await api("/api/relocation/export", { model: obj });
  if (!current()) return;
  // Validation bound the ID to this model. selectModel invalidates only
  // when that identity actually changes.
  if (obj.id !== model?.id && !allowReplacement()) return;
  renderModels({ models: [obj], status: "imported" });
  tell(
    "Imported model is checked by the server before inspecting, rebuilding or exporting.",
  );
});

document.addEventListener("reclay-runtime-reset", (event) => {
  // Discard pending replies. A completed preview is independent of the
  // worker that was interrupted and remains bound to unchanged inputs.
  revision++;
  pendingFile++;
  tell(event.detail, true);
});
