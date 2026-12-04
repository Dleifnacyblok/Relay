const MM_PER_POINT = 25.4 / 72;
const lineHeight = (fontSize) => fontSize * MM_PER_POINT * 1.25;
export const INVENTORY_INK = "#0f172a";

function tagRows(doc, entries, width, fontSize, scale) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  const rows = [];
  let row = [];
  let x = 0;
  for (const entry of entries) {
    const text = `${entry.tag} - ${entry.location || "No location"}`;
    const pieces = doc.splitTextToSize(text, width);
    if (pieces.length > 1) {
      if (row.length) rows.push(row);
      row = [];
      x = 0;
      pieces.forEach((piece) => rows.push([{ text: piece, x: 0, missing: !entry.location }]));
      continue;
    }
    const textWidth = doc.getTextWidth(text);
    if (row.length && x + textWidth > width) {
      rows.push(row);
      row = [];
      x = 0;
    }
    row.push({ text, x, missing: !entry.location });
    x += textWidth + 4 * scale;
  }
  if (row.length) rows.push(row);
  return rows.length ? rows : [[{ text: "No tags assigned", x: 0, missing: false }]];
}

function measureSet(doc, set, width, scale) {
  const nameFont = 9 * scale;
  const detailFont = 7.5 * scale;
  const nameLine = lineHeight(nameFont);
  const detailLine = lineHeight(detailFont);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(detailFont);
  const idText = set.setId ? `ID ${set.setId}` : "";
  const idWidth = idText ? Math.min(width * 0.3, doc.getTextWidth(idText) + scale) : 0;
  const idLines = idText ? doc.splitTextToSize(idText, idWidth) : [];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(nameFont);
  const nameLines = doc.splitTextToSize(set.setName, width - (idWidth ? idWidth + 4 * scale : 0));
  const headingHeight = Math.max(nameLines.length * nameLine, idLines.length * detailLine);
  const rows = tagRows(doc, set.entries, width, detailFont, scale);
  doc.setFont("helvetica", "italic");
  const notes = set.notes ? doc.splitTextToSize(`Notes: ${set.notes}`, width) : [];
  const noteGap = notes.length ? 0.5 * scale : 0;
  const gap = 1.8 * scale;
  return {
    nameLines, idLines, rows, notes, nameFont, detailFont, nameLine, detailLine,
    headingHeight, noteGap, gap,
    height: headingHeight + (rows.length + notes.length) * detailLine + noteGap + gap,
  };
}

export function fitInventoryPage(doc, sets, width, availableHeight) {
  let scale = 1;
  let blocks = sets.map((set) => measureSet(doc, set, width, scale));
  let height = blocks.reduce((total, block) => total + block.height, 0);
  while (height > availableHeight) {
    scale *= Math.min(0.98, availableHeight / height);
    blocks = sets.map((set) => measureSet(doc, set, width, scale));
    height = blocks.reduce((total, block) => total + block.height, 0);
  }
  return { blocks, height, scale };
}

export function drawInventoryBlocks(doc, blocks, x, top, width) {
  let y = top;
  for (const block of blocks) {
    const { nameLine, detailLine } = block;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(block.nameFont);
    doc.setTextColor(INVENTORY_INK);
    block.nameLines.forEach((line, index) => doc.text(line, x, y + nameLine * (index + 0.78)));
    doc.setFont("helvetica", "normal");
    doc.setFontSize(block.detailFont);
    doc.setTextColor("#64748b");
    block.idLines.forEach((line, index) => doc.text(line, x + width, y + detailLine * (index + 0.78), { align: "right" }));
    let detailY = y + block.headingHeight;
    for (const row of block.rows) {
      for (const chunk of row) {
        doc.setTextColor(chunk.missing ? "#b9263a" : "#475569");
        doc.text(chunk.text, x + chunk.x, detailY + detailLine * 0.78);
      }
      detailY += detailLine;
    }
    detailY += block.noteGap;
    doc.setFont("helvetica", "italic");
    doc.setTextColor("#64748b");
    block.notes.forEach((line, index) => doc.text(line, x, detailY + detailLine * (index + 0.78)));
    y += block.height;
    doc.setDrawColor("#e2e8f0");
    doc.setLineWidth(0.15);
    doc.line(x, y - block.gap / 2, x + width, y - block.gap / 2);
  }
  return y;
}