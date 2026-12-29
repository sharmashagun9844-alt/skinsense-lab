// ===== SECTION 1: SETTINGS =====
const SIZE = 224;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const NAMES = {
  akiec: "Actinic keratosis / Bowen's disease", bcc: "Basal cell carcinoma",
  bkl: "Benign keratosis", df: "Dermatofibroma", mel: "Melanoma",
  nv: "Mole (melanocytic nevus)", vasc: "Vascular lesion"
};
const $ = id => document.getElementById(id);
ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
ort.env.wasm.numThreads = 1;

// ===== SECTION 2: LOAD THE MODEL =====
const ready = (async () => {
  const response = await fetch("config.json");
  if (!response.ok) throw new Error("config.json not found");
  const config = await response.json();
  const session = await ort.InferenceSession.create("skin_model.onnx");
  return { config, session };
})();
ready.then(() => $("status").textContent = "Model ready. Choose a photo.")
     .catch(e => $("status").textContent = "Could not load the model: " + e.message);

// ===== SECTION 3: PREPARE THE IMAGE =====
// Resizes the same way as training (smooth bilinear shrink to 224 x 224)
function weights(from, to) {
  const scale = from / to, support = Math.max(scale, 1);
  return Array.from({ length: to }, (_, i) => {
    const centre = (i + 0.5) * scale;
    const list = [];
    let total = 0;
    for (let j = Math.max(0, Math.floor(centre - support)); j < Math.min(from, Math.ceil(centre + support)); j++) {
      const w = Math.max(0, 1 - Math.abs((j + 0.5 - centre) / support));
      if (w) { list.push([j, w]); total += w; }
    }
    return list.map(([j, w]) => [j, w / total]);
  });
}
function toTensor(image) {
  // naturalWidth is the real photo size, not the on-screen size
  const fullW = image.naturalWidth, fullH = image.naturalHeight;
  // Very large photos are first limited to 2000 px to save memory
  const limit = Math.min(1, 2000 / Math.max(fullW, fullH));
  const canvas = document.createElement("canvas");
  const W = canvas.width = Math.round(fullW * limit);
  const H = canvas.height = Math.round(fullH * limit);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, W, H);
  const src = ctx.getImageData(0, 0, W, H).data;
  const wx = weights(W, SIZE), wy = weights(H, SIZE);
  const rows = new Float32Array(H * SIZE * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < SIZE; x++)
      for (const [j, w] of wx[x])
        for (let c = 0; c < 3; c++) rows[(y * SIZE + x) * 3 + c] += src[(y * W + j) * 4 + c] * w;
  const out = new Float32Array(3 * SIZE * SIZE);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (const [j, w] of wy[y]) v += rows[(j * SIZE + x) * 3 + c] * w;
        out[c * SIZE * SIZE + y * SIZE + x] = (Math.round(v) / 255 - MEAN[c]) / STD[c];
      }
  return new ort.Tensor("float32", out, [1, 3, SIZE, SIZE]);
}

// ===== SECTION 4: PREDICT AND SHOW =====
function softmax(scores) {
  const top = Math.max(...scores);
  const e = scores.map(s => Math.exp(s - top));
  const sum = e.reduce((a, b) => a + b);
  return e.map(v => v / sum);
}
// Plain-language description of each class. "see" means a doctor visit is advised
const INFO = {
  akiec: { see: true, text: "Rough, scaly patches, often from sun damage. Some can turn into skin cancer." },
  bcc: { see: true, text: "A common skin cancer. It usually grows slowly and can be treated." },
  bkl: { see: false, text: "A group of non-cancerous growths, such as age spots or warty-looking patches." },
  df: { see: false, text: "A small, firm bump that is usually harmless." },
  mel: { see: true, text: "A serious skin cancer. Finding and treating it early matters a lot." },
  nv: { see: false, text: "A common mole. Most moles are harmless, but changes matter." },
  vasc: { see: false, text: "A mark made of blood vessels, such as a cherry spot. Usually harmless." }
};
function show(probs, config) {
  const ranked = config.classes.map((c, i) => [c, probs[i]]).sort((a, b) => b[1] - a[1]);
  const [top, score] = ranked[0];
  const flagged = probs[config.classes.indexOf("mel")] >= config.mel_threshold;
  const see = flagged || INFO[top].see;
  $("verdict").className = see ? "card alert" : "card";
  $("thumb").src = $("preview").src;
  $("headline").textContent = see ? "Please get this spot checked by a doctor" : "Keep an eye on this spot";
  $("meaning").textContent = `Closest match: ${NAMES[top]}. ${INFO[top].text}`;
  const percent = Math.round(score * 100);
  $("ring").style.setProperty("--v", percent);
  $("ring").setAttribute("aria-label", `Model score ${percent} percent`);
  $("ring").firstElementChild.textContent = `${percent}%\nmodel score`;
  const steps = see
    ? ["Book a visit with a skin doctor (dermatologist).", "Take a clear photo today so you can compare later.", "Go sooner if it is growing, changing or bleeding."]
    : ["This result does not prove the spot is harmless.", "Photograph it monthly and compare size, shape and colour.", "See a doctor if it is new, changing, itching or bleeding, or if you are worried."];
  $("steps").innerHTML = steps.map(t => `<li>${t}</li>`).join("");
  $("flag").textContent = flagged
    ? "⚠ Melanoma warning raised. Please show this spot to a doctor."
    : "No melanoma warning. This does not rule melanoma out.";
  $("bars").innerHTML = ranked.map(([c, p]) =>
    `<li><div><span>${NAMES[c]}</span><span>${(p * 100).toFixed(1)}%</span></div><progress max="1" value="${p}" aria-label="${NAMES[c]}"></progress></li>`).join("");
  $("report").hidden = false;
  $("report").focus({ preventScroll: true });
  $("report").scrollIntoView();
}

// ===== SECTION 5: WHEN A PHOTO IS CHOSEN =====
let latest = 0;
$("file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = "";
  const job = ++latest;
  $("report").hidden = true;
  $("status").textContent = "Analysing...";
  scrollTo(0, 0);
  try {
    const url = URL.createObjectURL(file);
    $("preview").src = url;
    document.body.classList.add("busy");
    await $("preview").decode();
    const { config, session } = await ready;
    const output = await session.run({ image: toTensor($("preview")) });
    if (job !== latest) return;
    $("status").textContent = "Done. Your report is below.";
    show(softmax(Array.from(output.scores.data)), config);
  } catch (e) {
    if (job === latest) $("status").textContent = "Could not analyse this photo: " + e.message;
  }
  if (job === latest) document.body.classList.remove("busy");
});

// ===== SECTION 6: 3D CARD TILT =====
if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
  document.querySelectorAll(".tilt").forEach(card => {
    card.addEventListener("pointermove", e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${-y * 7}deg) rotateY(${x * 7}deg)`;
    });
    card.addEventListener("pointerleave", () => card.style.transform = "");
  });

// ===== SECTION 7: MAKE IT INSTALLABLE =====
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
