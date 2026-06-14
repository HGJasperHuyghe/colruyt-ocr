/* ===== State ===== */
let selectedFiles = [];
let parsedResults = [];
let activeTab = 0;

/* ===== DOM refs ===== */
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('fileInput');
const cameraInput = document.getElementById('cameraInput');
const previewGrid = document.getElementById('preview-grid');
const uploadActions = document.getElementById('upload-actions');
const parseBtn = document.getElementById('parseBtn');
const clearBtn = document.getElementById('clearBtn');
const progressSection = document.getElementById('progress-section');
const progressLabel = document.getElementById('progress-label');
const resultsSection = document.getElementById('results-section');
const resultsTabs = document.getElementById('results-tabs');
const resultsContent = document.getElementById('results-content');
const totalsBar = document.getElementById('totals-bar');
const downloadBtn = document.getElementById('downloadBtn');
const errorBanner = document.getElementById('error-banner');

/* ===== File handling ===== */
function addFiles(files) {
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    if (selectedFiles.some(f => f.name === file.name && f.size === file.size)) continue;
    selectedFiles.push(file);
  }
  renderPreviews();
}

function removeFile(index) {
  selectedFiles.splice(index, 1);
  renderPreviews();
}

function renderPreviews() {
  previewGrid.innerHTML = '';
  for (let i = 0; i < selectedFiles.length; i++) {
    const file = selectedFiles[i];
    const url = URL.createObjectURL(file);
    const item = document.createElement('div');
    item.className = 'preview-item';
    item.innerHTML = `
      <img src="${url}" alt="${escapeHtml(file.name)}" />
      <span class="preview-label">${escapeHtml(file.name)}</span>
      <button class="preview-remove" title="Verwijderen" data-index="${i}">&times;</button>
    `;
    previewGrid.appendChild(item);
  }
  previewGrid.hidden = selectedFiles.length === 0;
  uploadActions.hidden = selectedFiles.length === 0;
  previewGrid.querySelectorAll('.preview-remove').forEach(btn => {
    btn.addEventListener('click', () => removeFile(+btn.dataset.index));
  });
}

/* ===== Drag & drop ===== */
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', e => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over'); });
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  addFiles(e.dataTransfer.files);
});

fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
cameraInput.addEventListener('change', () => { addFiles(cameraInput.files); cameraInput.value = ''; });

clearBtn.addEventListener('click', () => { selectedFiles = []; renderPreviews(); });

/* ===== Parse ===== */
parseBtn.addEventListener('click', async () => {
  if (selectedFiles.length === 0) return;

  progressLabel.textContent = `${selectedFiles.length} kassabon${selectedFiles.length > 1 ? 'nen' : ''} worden verwerkt…`;
  progressSection.hidden = false;
  resultsSection.hidden = true;
  errorBanner.hidden = true;
  parseBtn.disabled = true;
  clearBtn.disabled = true;

  const formData = new FormData();
  for (const file of selectedFiles) formData.append('receipts', file);

  try {
    const res = await fetch('/api/parse-receipts', { method: 'POST', body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error(err.error || 'Serverfout');
    }
    const json = await res.json();
    parsedResults = json.results || [];
    renderResults(json.errors || []);
  } catch (err) {
    showError(`Fout bij verwerking: ${err.message}`);
    resultsSection.hidden = false;
  } finally {
    progressSection.hidden = true;
    parseBtn.disabled = false;
    clearBtn.disabled = false;
  }
});

/* ===== Render results ===== */
function renderResults(errors) {
  errorBanner.hidden = true;
  resultsTabs.innerHTML = '';
  resultsContent.innerHTML = '';
  totalsBar.innerHTML = '';

  if (errors.length > 0) {
    errorBanner.hidden = false;
    errorBanner.innerHTML = `<strong>Fouten bij verwerking:</strong><ul>` +
      errors.map(e => `<li>${escapeHtml(e.filename)}: ${escapeHtml(e.error)}</li>`).join('') + `</ul>`;
  }

  if (parsedResults.length === 0) {
    if (errors.length === 0) showError('Geen resultaten ontvangen.');
    return;
  }

  resultsSection.hidden = false;
  activeTab = 0;

  parsedResults.forEach((r, i) => {
    const btn = document.createElement('button');
    btn.className = 'tab-btn' + (i === 0 ? ' active' : '');
    btn.textContent = r.data?.winkel?.naam || r.filename;
    btn.addEventListener('click', () => switchTab(i));
    resultsTabs.appendChild(btn);
  });

  parsedResults.forEach((r, i) => {
    const panel = document.createElement('div');
    panel.id = `tab-panel-${i}`;
    panel.hidden = i !== 0;
    panel.innerHTML = buildReceiptPanel(r);
    resultsContent.appendChild(panel);
  });

  renderTotalsBar();
  resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function switchTab(index) {
  activeTab = index;
  document.querySelectorAll('.tab-btn').forEach((btn, i) => btn.classList.toggle('active', i === index));
  parsedResults.forEach((_, i) => {
    const panel = document.getElementById(`tab-panel-${i}`);
    if (panel) panel.hidden = i !== index;
  });
  renderTotalsBar();
}

function buildReceiptPanel(result) {
  const d = result.data || {};
  const w = d.winkel || {};
  const artikelen = d.artikelen || [];

  const infoHtml = `<div class="receipt-info">
    ${w.naam ? `<div><span class="info-label">Winkel</span><span class="info-value">${escapeHtml(w.naam)}</span></div>` : ''}
    ${w.datum ? `<div><span class="info-label">Datum</span><span class="info-value">${escapeHtml(w.datum)}</span></div>` : ''}
    ${w.tijd ? `<div><span class="info-label">Tijd</span><span class="info-value">${escapeHtml(w.tijd)}</span></div>` : ''}
    ${w.kassabonNr ? `<div><span class="info-label">Kassabon</span><span class="info-value">${escapeHtml(w.kassabonNr)}</span></div>` : ''}
  </div>`;

  const cards = artikelen.length > 0
    ? artikelen.map(a => `
      <div class="article-card">
        <span class="article-name">${escapeHtml(a.benaming ?? '–')}</span>
        <span class="article-nr">${a.artNr ? 'Art. ' + escapeHtml(a.artNr) : ''}</span>
        <div class="article-footer">
          <span class="article-qty">${fmtQty(a.hoeveelheid, a.eenheid)}</span>
          <span class="article-price">€ ${fmtNum(a.bedrag)}</span>
        </div>
      </div>`).join('')
    : `<div style="padding:20px;color:var(--color-foreground-light);grid-column:1/-1">Geen artikelen gevonden.</div>`;

  return `${infoHtml}<div class="articles-grid">${cards}</div>`;
}

function renderTotalsBar() {
  const result = parsedResults[activeTab];
  if (!result) { totalsBar.innerHTML = ''; return; }
  const t = result.data?.totalen || {};
  const artikelen = result.data?.artikelen || [];
  const aantalStuks = artikelen.reduce((sum, a) => sum + (a.eenheid === 'kg' ? 1 : (a.hoeveelheid || 1)), 0);

  totalsBar.innerHTML = `
    ${t.korting ? `<div class="total-item savings"><span class="total-label">Bespaard</span><span class="total-value">€ ${fmtNum(t.korting)}</span></div>` : ''}
    <div class="total-item"><span class="total-label">Artikelen</span><span class="total-value">${aantalStuks}</span></div>
    ${t.totaal != null ? `<div class="total-item highlight"><span class="total-label">Totaal</span><span class="total-value">€ ${fmtNum(t.totaal)}</span></div>` : ''}
  `;
}

/* ===== CSV download ===== */
downloadBtn.addEventListener('click', () => {
  const bom = '﻿';
  const blob = new Blob([bom + generateCsv()], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `colruyt-kassabonnen-${datestamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

function generateCsv() {
  const headers = ['Datum', 'Winkel', 'Kassabon Nr', 'Art.Nr', 'Benaming', 'Hoeveelheid', 'Eenheid', 'Eenheidsprijs (€)', 'Bedrag (€)'];
  const rows = [headers.map(csvCell).join(';')];

  for (const result of parsedResults) {
    const d = result.data || {};
    const w = d.winkel || {};
    for (const a of (d.artikelen || [])) {
      rows.push([
        w.datum ?? '',
        w.naam ?? '',
        w.kassabonNr ?? '',
        a.artNr ?? '',
        a.benaming ?? '',
        fmtDecimalBe(a.hoeveelheid),
        a.eenheid ?? 'stuks',
        fmtDecimalBe(a.eenheidsprijs),
        fmtDecimalBe(a.bedrag)
      ].map(csvCell).join(';'));
    }
    if (parsedResults.length > 1) rows.push('');
  }
  return rows.join('\r\n');
}

/* ===== Utilities ===== */
function csvCell(val) {
  const str = val == null ? '' : String(val);
  return (str.includes(';') || str.includes('"') || str.includes('\n'))
    ? '"' + str.replace(/"/g, '""') + '"'
    : str;
}

function fmtDecimalBe(val) {
  if (val == null) return '';
  return Number(val).toFixed(2).replace('.', ',');
}

function fmtNum(val) {
  if (val == null) return '–';
  return Number(val).toFixed(2).replace('.', ',');
}

function fmtQty(qty, eenheid) {
  if (qty == null) return '–';
  return eenheid === 'kg' ? `${fmtNum(qty)} kg` : `${qty} ${eenheid || 'st'}`;
}

function datestamp() {
  return new Date().toISOString().slice(0, 10);
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showError(msg) {
  errorBanner.hidden = false;
  errorBanner.textContent = msg;
}
