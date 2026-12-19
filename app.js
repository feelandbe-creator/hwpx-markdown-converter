import { hwpxToMarkdown } from './converter.js';

const drop = document.getElementById('drop');
const input = document.getElementById('file');
const status = document.getElementById('status');
const guide = document.getElementById('hwp-guide');
const result = document.getElementById('result');
const mdEl = document.getElementById('md');
const preview = document.getElementById('preview');
const statsEl = document.getElementById('stats');
let currentName = 'document';

drop.addEventListener('click', () => input.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') input.click(); });
['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) handle(f); });
input.addEventListener('change', () => { if (input.files[0]) handle(input.files[0]); });
document.getElementById('sample').addEventListener('click', async () => {
  status.textContent = '샘플 불러오는 중…';
  try {
    const res = await fetch('sample/sample.hwpx');
    if (!res.ok) throw new Error('샘플 파일을 불러오지 못했습니다.');
    const blob = await res.blob();
    await handle(new File([blob], 'sample.hwpx'));
  } catch (err) {
    status.textContent = `⚠️ ${err.message}`;
  }
});

async function handle(file) {
  guide.hidden = true; result.hidden = true;
  currentName = file.name.replace(/\.(hwpx|hwp)$/i, '') || 'document';
  const buf = await file.arrayBuffer();
  const head = new Uint8Array(buf.slice(0, 4));
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (!isZip) { guide.hidden = false; status.textContent = ''; return; }
  status.textContent = '변환 중…';
  try {
    const { markdown, stats } = await hwpxToMarkdown(buf);
    mdEl.value = markdown;
    preview.innerHTML = renderPreview(markdown);
    statsEl.textContent = `${file.name} · 문단 ${stats.paragraphs}개 · 표 ${stats.tables}개 · ${markdown.length.toLocaleString()}자`;
    result.hidden = false;
    status.textContent = '✅ 변환 완료 — 파일은 이 브라우저 밖으로 나가지 않았습니다.';
  } catch (err) {
    status.textContent = `⚠️ ${err.message}`;
  }
}

document.getElementById('copy').addEventListener('click', async (e) => {
  await navigator.clipboard.writeText(mdEl.value);
  e.target.textContent = '✅ 복사됨';
  setTimeout(() => { e.target.textContent = '📋 복사'; }, 1500);
});
document.getElementById('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([mdEl.value], { type: 'text/markdown;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${currentName}.md` });
  a.click(); URL.revokeObjectURL(url);
});
mdEl.addEventListener('input', () => { preview.innerHTML = renderPreview(mdEl.value); });

// Tiny safe Markdown preview (escape first, then a few constructs).
function renderPreview(md) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (s) => esc(s)
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(/\\\|/g, '|');
  const lines = md.split('\n'); const out = []; let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\|.*\|$/.test(line) && /^\|[\s:|-]+\|$/.test(lines[i + 1] || '')) {
      const cells = (r) => r.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim());
      out.push('<table><thead><tr>' + cells(line).map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>');
      i += 2;
      while (i < lines.length && /^\|.*\|$/.test(lines[i])) {
        out.push('<tr>' + cells(lines[i]).map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>'); i++;
      }
      out.push('</tbody></table>'); continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)/);
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (/^-\s+/.test(line)) out.push(`<ul><li>${inline(line.slice(2))}</li></ul>`);
    else if (line.trim() === '---') out.push('<hr>');
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    i++;
  }
  return out.join('\n');
}
