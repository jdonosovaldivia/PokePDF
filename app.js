const galleryInput = document.querySelector("#galleryInput");
const pageList = document.querySelector("#pageList");
const emptyState = document.querySelector("#emptyState");
const clearButton = document.querySelector("#clearButton");
const makePdfButton = document.querySelector("#makePdfButton");
const pageCount = document.querySelector("#pageCount");
const message = document.querySelector("#message");
const downloadLink = document.querySelector("#downloadLink");
const qualityRange = document.querySelector("#qualityRange");
const qualityLabel = document.querySelector("#qualityLabel");
const enhanceToggle = document.querySelector("#enhanceToggle");
const sizeEstimate = document.querySelector("#sizeEstimate");
const pdfNameInput = document.querySelector("#pdfNameInput");

const pages = [];

function setMessage(text) {
  message.textContent = text;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function qualityText(value) {
  if (value < 62) return "Alta compresión";
  if (value > 82) return "Alta calidad";
  return "Media";
}

function updateQualityLabel() {
  qualityLabel.textContent = qualityText(Number(qualityRange.value));
}

function cleanFileName(name) {
  return name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^\.+/, "");
}

function appendPdfExtension(baseName) {
  return baseName.toLowerCase().endsWith(".pdf") ? baseName : `${baseName}.pdf`;
}

function requestPdfFileName() {
  let baseName = cleanFileName(pdfNameInput.value);
  if (baseName) return appendPdfExtension(baseName);

  const typedName = window.prompt("Ingresa un nombre para el PDF:");
  if (typedName === null) {
    setMessage("Ingresa un nombre para generar el PDF.");
    return null;
  }

  pdfNameInput.value = typedName.trim();
  baseName = cleanFileName(typedName);
  if (!baseName) {
    window.alert("Por favor ingresa un nombre para el PDF.");
    setMessage("Por favor ingresa un nombre para el PDF.");
    return null;
  }

  return appendPdfExtension(baseName);
}

function estimateProcessedBytes(page) {
  const quality = Number(qualityRange.value) / 100;
  const enhancementFactor = enhanceToggle.checked ? 1.04 : 1;

  if (!page.width || !page.height) {
    return page.file.size * (0.42 + quality * 0.38) * enhancementFactor;
  }

  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(page.width, page.height));
  const pixels = Math.round(page.width * scale) * Math.round(page.height * scale);
  const jpegDensity = 0.16 + quality * 0.28;
  return pixels * jpegDensity * enhancementFactor;
}

function updateSizeEstimate() {
  const overhead = pages.length ? 80 * 1024 + pages.length * 18 * 1024 : 0;
  const bytes = pages.reduce((total, page) => total + estimateProcessedBytes(page), overhead);
  sizeEstimate.textContent = `Peso estimado: ${formatBytes(bytes)}`;
}

function renderPages() {
  pageList.innerHTML = "";
  emptyState.hidden = pages.length > 0;
  clearButton.disabled = pages.length === 0;
  makePdfButton.disabled = pages.length === 0;
  pageCount.textContent = `${pages.length} ${pages.length === 1 ? "página" : "páginas"}`;

  pages.forEach((page, index) => {
    const item = document.createElement("li");
    item.className = "page-item";
    item.draggable = true;
    item.dataset.index = String(index);

    item.innerHTML = `
      <div class="page-thumb"><img alt="Página ${index + 1}" src="${page.previewUrl}"></div>
      <div class="page-meta">
        <strong>Página ${index + 1}</strong>
        <span>${page.name} · ${formatBytes(page.file.size)}</span>
      </div>
      <div class="page-controls">
        <button class="icon-button" type="button" data-action="up" aria-label="Subir página ${index + 1}" ${index === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-button" type="button" data-action="down" aria-label="Bajar página ${index + 1}" ${index === pages.length - 1 ? "disabled" : ""}>↓</button>
        <button class="icon-button delete" type="button" data-action="delete" aria-label="Eliminar página ${index + 1}">×</button>
      </div>
    `;

    pageList.appendChild(item);
  });

  updateSizeEstimate();
}

function addFiles(fileList, options = {}) {
  const files = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
  if (!files.length) return;

  files.forEach((file) => {
    pages.push({
      file,
      name: file.name || `foto-${pages.length + 1}.jpg`,
      previewUrl: URL.createObjectURL(file),
      width: 0,
      height: 0,
    });

    const page = pages[pages.length - 1];
    readImage(file)
      .then((img) => {
        page.width = img.naturalWidth;
        page.height = img.naturalHeight;
        URL.revokeObjectURL(img.src);
        updateSizeEstimate();
      })
      .catch(() => {});
  });

  if (!options.silent) {
    setMessage(`${files.length} ${files.length === 1 ? "foto seleccionada" : "fotos seleccionadas"}.`);
  }
  renderPages();
}

function movePage(from, to) {
  if (to < 0 || to >= pages.length) return;
  const [page] = pages.splice(from, 1);
  pages.splice(to, 0, page);
  renderPages();
}

function deletePage(index) {
  const [page] = pages.splice(index, 1);
  if (page) URL.revokeObjectURL(page.previewUrl);
  renderPages();
  setMessage("Página eliminada.");
}

function clearPages() {
  pages.splice(0).forEach((page) => URL.revokeObjectURL(page.previewUrl));
  downloadLink.hidden = true;
  downloadLink.removeAttribute("href");
  renderPages();
  setMessage("Lista limpia.");
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo leer una imagen."));
    img.src = URL.createObjectURL(file);
  });
}

function clamp(value) {
  return Math.max(0, Math.min(255, value));
}

function enhanceImage(ctx, width, height) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const source = imageData.data;
  const adjusted = new Uint8ClampedArray(source);
  const brightness = 5;
  const contrast = 1.08;

  for (let index = 0; index < adjusted.length; index += 4) {
    adjusted[index] = clamp((adjusted[index] - 128) * contrast + 128 + brightness);
    adjusted[index + 1] = clamp((adjusted[index + 1] - 128) * contrast + 128 + brightness);
    adjusted[index + 2] = clamp((adjusted[index + 2] - 128) * contrast + 128 + brightness);
  }

  const sharpened = new Uint8ClampedArray(adjusted);
  const amount = 0.18;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const offset = (y * width + x) * 4;

      for (let channel = 0; channel < 3; channel += 1) {
        const center = adjusted[offset + channel];
        const top = adjusted[offset - width * 4 + channel];
        const right = adjusted[offset + 4 + channel];
        const bottom = adjusted[offset + width * 4 + channel];
        const left = adjusted[offset - 4 + channel];
        const sharpen = center * 5 - top - right - bottom - left;
        sharpened[offset + channel] = clamp(center * (1 - amount) + sharpen * amount);
      }
    }
  }

  imageData.data.set(sharpened);
  ctx.putImageData(imageData, 0, 0);
}

async function compressImage(file, quality, enhance) {
  const img = await readImage(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.round(img.naturalWidth * scale);
  const height = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  canvas.width = width;
  canvas.height = height;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(img.src);

  if (enhance) {
    enhanceImage(ctx, width, height);
  }

  return {
    dataUrl: canvas.toDataURL("image/jpeg", quality),
    width,
    height,
  };
}

function placeImage(pdf, image) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;
  const ratio = Math.min(maxWidth / image.width, maxHeight / image.height);
  const width = image.width * ratio;
  const height = image.height * ratio;
  const x = (pageWidth - width) / 2;
  const y = (pageHeight - height) / 2;

  pdf.addImage(image.dataUrl, "JPEG", x, y, width, height, undefined, "FAST");
}

async function createPdf() {
  if (!window.jspdf?.jsPDF) {
    throw new Error("jsPDF no está disponible. Recarga la app y vuelve a intentar.");
  }

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const quality = Number(qualityRange.value) / 100;
  const enhance = enhanceToggle.checked;

  for (let index = 0; index < pages.length; index += 1) {
    setMessage(`Procesando página ${index + 1} de ${pages.length}...`);
    const image = await compressImage(pages[index].file, quality, enhance);
    if (index > 0) pdf.addPage();
    placeImage(pdf, image);
  }

  return pdf.output("blob");
}

async function generateAndShare() {
  const fileName = requestPdfFileName();
  if (!fileName) return;

  try {
    makePdfButton.disabled = true;
    downloadLink.hidden = true;
    setMessage("Creando PDF...");

    const blob = await createPdf();
    const file = new File([blob], fileName, { type: "application/pdf" });
    const url = URL.createObjectURL(blob);

    downloadLink.href = url;
    downloadLink.download = fileName;
    downloadLink.hidden = false;

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: "PokéPDF",
        text: "PDF de hojas de carpeta Pokémon.",
      });
      setMessage("PDF listo para compartir.");
    } else {
      setMessage("PDF listo. Usa Descargar PDF para compartirlo.");
    }
  } catch (error) {
    setMessage(error.message || "No se pudo generar el PDF.");
  } finally {
    makePdfButton.disabled = pages.length === 0;
  }
}

galleryInput.addEventListener("change", (event) => {
  addFiles(event.target.files);
  galleryInput.value = "";
});

pageList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  const item = event.target.closest(".page-item");
  if (!button || !item) return;

  const index = Number(item.dataset.index);
  const action = button.dataset.action;

  if (action === "up") movePage(index, index - 1);
  if (action === "down") movePage(index, index + 1);
  if (action === "delete") deletePage(index);
});

let draggedIndex = null;

pageList.addEventListener("dragstart", (event) => {
  const item = event.target.closest(".page-item");
  if (!item) return;
  draggedIndex = Number(item.dataset.index);
});

pageList.addEventListener("dragover", (event) => {
  event.preventDefault();
});

pageList.addEventListener("drop", (event) => {
  event.preventDefault();
  const item = event.target.closest(".page-item");
  if (!item || draggedIndex === null) return;
  const targetIndex = Number(item.dataset.index);
  movePage(draggedIndex, targetIndex);
  draggedIndex = null;
});

clearButton.addEventListener("click", clearPages);
makePdfButton.addEventListener("click", generateAndShare);
pdfNameInput.addEventListener("input", () => {
  if (!downloadLink.hidden && downloadLink.href) {
    const baseName = cleanFileName(pdfNameInput.value);
    if (baseName) {
      downloadLink.download = appendPdfExtension(baseName);
    }
  }
});
downloadLink.addEventListener("click", (event) => {
  const fileName = requestPdfFileName();
  if (!fileName) {
    event.preventDefault();
    return;
  }
  downloadLink.download = fileName;
});
qualityRange.addEventListener("input", () => {
  updateQualityLabel();
  updateSizeEstimate();
});
enhanceToggle.addEventListener("change", updateSizeEstimate);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

updateQualityLabel();
renderPages();
