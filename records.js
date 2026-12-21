'use strict';

// Local high-score table, persisted in localStorage. All access is wrapped in try/catch.
const RECORDS_KEY = 'tetris-records';
const LAST_NAME_KEY = 'tetris-last-name';
const MAX_RECORDS = 5;
const NAME_MAX_LEN = 12;

function loadRecords() {
  const rec = { top: [], bestCombo: 0, maxLines: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.top)) {
        rec.top = raw.top
          .filter(e => e && Number.isFinite(e.score))
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_RECORDS);
      }
      rec.bestCombo = Number(raw.bestCombo) || 0;
      rec.maxLines = Number(raw.maxLines) || 0;
    }
  } catch (e) { /* ignore */ }
  return rec;
}

function saveRecords(rec) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (e) { /* ignore */ }
}

function resetRecords() {
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* ignore */ }
}

function getLastName() {
  try { return localStorage.getItem(LAST_NAME_KEY) || ''; } catch (e) { return ''; }
}

function setLastName(name) {
  try { localStorage.setItem(LAST_NAME_KEY, name); } catch (e) { /* ignore */ }
}

// True if a score would enter the top table.
function qualifiesForTop(rec, sc) {
  return sc > 0 && (rec.top.length < MAX_RECORDS || sc > rec.top[rec.top.length - 1].score);
}

// Updates bestCombo / maxLines (always, even when the score doesn't qualify).
function updateRecordStats(rec, comboVal, linesVal) {
  rec.bestCombo = Math.max(rec.bestCombo, comboVal);
  rec.maxLines = Math.max(rec.maxLines, linesVal);
  saveRecords(rec);
}

// Inserts an entry; returns its index in the table (-1 if it didn't make it).
function insertRecord(rec, entry) {
  rec.top.push(entry);
  rec.top.sort((a, b) => b.score - a.score); // stable: ties keep older entries first
  rec.top = rec.top.slice(0, MAX_RECORDS);
  saveRecords(rec);
  return rec.top.indexOf(entry);
}

function cell(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

// Renders the table into `container` (replacing its content); highlightIdx marks a row.
function renderRecordsTable(container, rec, highlightIdx) {
  container.textContent = '';
  const table = document.createElement('table');
  table.className = 'records-table';
  const head = document.createElement('tr');
  ['#', 'NAME', 'SCORE', 'LINES'].forEach(h => head.appendChild(cell('th', h)));
  table.appendChild(head);
  if (!rec.top.length) {
    const tr = document.createElement('tr');
    const td = cell('td', 'No records yet');
    td.colSpan = 4;
    td.className = 'records-empty';
    tr.appendChild(td);
    table.appendChild(tr);
  }
  rec.top.forEach((e, i) => {
    const tr = document.createElement('tr');
    if (i === highlightIdx) tr.className = 'highlight';
    tr.appendChild(cell('td', String(i + 1)));
    tr.appendChild(cell('td', e.name || '---'));
    tr.appendChild(cell('td', Number(e.score).toLocaleString()));
    tr.appendChild(cell('td', String(e.lines ?? '')));
    table.appendChild(tr);
  });
  container.appendChild(table);
}

function renderRecordsStats(el, rec) {
  el.textContent = `Best combo: x${rec.bestCombo} · Max lines: ${rec.maxLines}`;
}
