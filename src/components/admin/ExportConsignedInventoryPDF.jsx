import { useState } from "react";
import { jsPDF } from "jspdf";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addFooters, getFilename } from "@/lib/pdfUtils";

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const FAINT = [148, 163, 184];
const ACCENT = [79, 70, 229];
const TEAL = [13, 148, 136];
const LINE = [226, 232, 240];
const GREEN = [21, 122, 74];
const AMBER = [161, 98, 7];
const RED = [185, 38, 58];

const MFR_ORDER = ["Globus", "Nuvasive"];
const mfrColor = (m) => (m === "Globus" ? ACCENT : m === "Nuvasive" ? TEAL : MUTED);

const fit = (doc, value, maxW) => {
  let s = String(value ?? "");
  if (doc.getTextWidth(s) <= maxW) return s;
  while (s.length > 1 && doc.getTextWidth(`${s}…`) > maxW) s = s.slice(0, -1);
  return `${s}…`;
};

function buildReport(consignedSets) {
  const doc = new jsPDF();
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const L = 14;
  const R = PW - 14;
  const asOf = new Date();

  const sets = consignedSets.map((cs) => {
    const tags = cs.tagNumbers || [];
    const homes = cs.homeAccounts || [];
    const placed = tags.filter((_, i) => (homes[i] || "").trim()).length;
    return { ...cs, tags, homes, placed, mfr: cs.manufacturer || "Other" };
  });

  const totalTags = sets.reduce((a, s) => a + s.tags.length, 0);
  const totalPlaced = sets.reduce((a, s) => a + s.placed, 0);
  const totalSets = sets.length;
  const avgTags = totalSets ? totalTags / totalSets : 0;

  const mfrKeys = [
    ...MFR_ORDER.filter((m) => sets.some((s) => s.mfr === m)),
    ...[...new Set(sets.map((s) => s.mfr))].filter((m) => !MFR_ORDER.includes(m)),
  ];
  const mfrRows = mfrKeys.map((m) => {
    const group = sets.filter((s) => s.mfr === m);
    const tags = group.reduce((a, s) => a + s.tags.length, 0);
    const placed = group.reduce((a, s) => a + s.placed, 0);
    return { mfr: m, sets: group.length, tags, placed, unplaced: tags - placed };
  });

  const unplaced = sets.flatMap((s) =>
    s.tags.map((t, i) => ({ tag: String(t || "—"), home: (s.homes[i] || "").trim(), set: s.setName || "Unnamed set" }))
  ).filter((t) => !t.home);

  const text = (t, x, y, { size = 8, bold = false, color = INK, align = "left" } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(String(t), x, y, { align });
  };

  const title = (t, sub) => {
    text("RELAY / CONSIGNED INVENTORY", L, 16, { size: 8, bold: true, color: ACCENT });
    text(t, L, 25.6, { size: 19, bold: true });
    text(sub, L, 31, { size: 7.4, color: MUTED });
  };

  // ---------- Page 1: summary ----------
  title(
    "Territory consignment",
    `Generated ${asOf.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} | ${totalSets} set${
      totalSets !== 1 ? "s" : ""
    } | ${totalTags} tag${totalTags !== 1 ? "s" : ""}`
  );

  text("TOTAL TAGS TRACKED", L, 41.5, { size: 7.2, bold: true, color: MUTED });
  text(String(totalTags), L, 57, { size: 34, bold: true });
  text(
    `${totalSets} set${totalSets !== 1 ? "s" : ""} across ${mfrKeys.length} manufacturer${mfrKeys.length !== 1 ? "s" : ""}`,
    L,
    63.4,
    { size: 8, color: MUTED }
  );

  doc.setFillColor(243, 244, 248);
  doc.rect(L, 70, R - L, 16, "F");
  const stats = [
    ["PLACED", String(totalPlaced), GREEN],
    ["NO LOCATION", String(totalTags - totalPlaced), totalTags - totalPlaced > 0 ? RED : GREEN],
    ["SETS", String(totalSets), INK],
    ["AVG TAGS / SET", avgTags ? avgTags.toFixed(1) : "0", INK],
  ];
  stats.forEach(([label, value, color], i) => {
    const x = L + 4 + i * ((R - L - 8) / 4);
    text(label, x, 75.5, { size: 6.4, bold: true, color: MUTED });
    text(value, x, 83.2, { size: 13.5, bold: true, color });
  });

  text("Inventory mix", L, 96, { size: 11.5, bold: true });
  const barY = 99.5;
  const barW = R - L;
  const mixBase = totalTags || totalSets || 1;
  let bx = L;
  mfrRows.forEach((row) => {
    const value = totalTags ? row.tags : row.sets;
    const w = (value / mixBase) * barW;
    if (w > 0) {
      doc.setFillColor(...mfrColor(row.mfr));
      doc.rect(bx, barY, w, 2.6, "F");
    }
    bx += w;
  });
  let lx = L;
  mfrRows.forEach((row) => {
    text(
      `${row.mfr} · ${totalTags ? `${row.tags} tags` : `${row.sets} sets`}`,
      lx,
      107.2,
      { size: 6.8, bold: true, color: mfrColor(row.mfr) }
    );
    lx += doc.getTextWidth(`${row.mfr} · ${totalTags ? `${row.tags} tags` : `${row.sets} sets`}`) + 8;
  });

  text("Coverage by manufacturer", L, 117.5, { size: 11.5, bold: true });
  const cols = { mfr: L + 1, sets: 118, tags: 140, placed: 166, unplaced: R };
  text("MANUFACTURER", cols.mfr, 122.6, { size: 6.2, bold: true, color: MUTED });
  text("SETS", cols.sets, 122.6, { size: 6.2, bold: true, color: MUTED, align: "right" });
  text("TAGS", cols.tags, 122.6, { size: 6.2, bold: true, color: MUTED, align: "right" });
  text("PLACED", cols.placed, 122.6, { size: 6.2, bold: true, color: MUTED, align: "right" });
  text("NO LOC.", cols.unplaced, 122.6, { size: 6.2, bold: true, color: MUTED, align: "right" });
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.2);
  doc.line(L, 124.6, R, 124.6);

  mfrRows.forEach((row, i) => {
    const base = 130 + i * 7;
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(L, 125.4 + i * 7, R - L, 7, "F");
    }
    text(fit(doc, row.mfr, 100), cols.mfr, base, { size: 7.6, bold: true, color: mfrColor(row.mfr) });
    text(String(row.sets), cols.sets, base, { size: 7.6, align: "right" });
    text(String(row.tags), cols.tags, base, { size: 7.6, align: "right" });
    text(String(row.placed), cols.placed, base, { size: 7.6, align: "right", color: GREEN });
    text(String(row.unplaced), cols.unplaced, base, {
      size: 7.6,
      bold: row.unplaced > 0,
      align: "right",
      color: row.unplaced > 0 ? RED : GREEN,
    });
  });

  const attentionY = 125.4 + mfrRows.length * 7 + 12;
  text("Tags without a location", L, attentionY, { size: 11.5, bold: true });
  text(
    unplaced.length
      ? `${unplaced.length} tag${unplaced.length !== 1 ? "s" : ""} not assigned to an account yet.`
      : "Every tag is assigned to an account.",
    L,
    attentionY + 4,
    { size: 6.9, color: unplaced.length ? AMBER : GREEN }
  );

  const listTop = attentionY + 10;
  if (unplaced.length === 0) {
    text("Nothing outstanding.", L + 1, listTop, { size: 7.2, color: MUTED });
  } else {
    const maxRows = Math.max(1, Math.floor((PH - 26 - listTop) / 6.2));
    unplaced.slice(0, maxRows).forEach((row, i) => {
      const base = listTop + i * 6.2;
      if (i % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(L, base - 4.2, R - L, 6.2, "F");
      }
      text(row.tag, L + 1, base, { size: 7.4, bold: true, color: RED });
      text(fit(doc, row.set, 150), L + 34, base, { size: 7.2, color: INK });
    });
    if (unplaced.length > maxRows) {
      text(`+ ${unplaced.length - maxRows} more — see the Territory tab.`, L + 1, listTop + maxRows * 6.2, {
        size: 6.6,
        color: MUTED,
      });
    }
  }

  // ---------- Page 2: set directory ----------
  doc.addPage();
  title(
    "Set directory",
    `${totalSets} set${totalSets !== 1 ? "s" : ""} | ${totalTags} tag${totalTags !== 1 ? "s" : ""} | grouped by manufacturer`
  );

  doc.setFillColor(...ACCENT);
  doc.rect(L, 37, R - L, 5, "F");
  const hx = { name: L + 2, mfr: 104, tags: 152, loc: 158 };
  text("SET", hx.name, 40.4, { size: 6.2, bold: true, color: [255, 255, 255] });
  text("MFR", hx.mfr, 40.4, { size: 6.2, bold: true, color: [255, 255, 255] });
  text("TAGS", hx.tags, 40.4, { size: 6.2, bold: true, color: [255, 255, 255], align: "right" });
  text("LOCATION(S)", hx.loc, 40.4, { size: 6.2, bold: true, color: [255, 255, 255] });

  const sorted = [...sets].sort((a, b) => {
    const ai = mfrKeys.indexOf(a.mfr);
    const bi = mfrKeys.indexOf(b.mfr);
    if (ai !== bi) return ai - bi;
    return String(a.setName || "").localeCompare(String(b.setName || ""));
  });

  const top = 43.6;
  const bottom = PH - 24;
  const space = bottom - top;
  const pitch = Math.max(3.1, Math.min(5.6, space / Math.max(sorted.length, 1)));
  const maxRows = Math.max(1, Math.floor(space / pitch));
  const shown = sorted.slice(0, maxRows);

  shown.forEach((s, i) => {
    const rowTop = top + i * pitch;
    const base = rowTop + pitch * 0.72;
    if (i % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(L, rowTop, R - L, pitch, "F");
    }
    text(fit(doc, s.setName || "Unnamed set", 82), hx.name, base, { size: 6.8, bold: true });
    text(fit(doc, s.mfr, 22), hx.mfr, base, { size: 6.4, color: mfrColor(s.mfr) });
    text(String(s.tags.length), hx.tags, base, { size: 6.6, align: "right" });
    const locs = [...new Set(s.homes.filter((h) => (h || "").trim()))];
    text(fit(doc, locs.length ? locs.join(", ") : "No location", 38), hx.loc, base, {
      size: 6.4,
      color: locs.length ? INK : RED,
    });
  });

  const noteY = top + shown.length * pitch + 5;
  const note =
    shown.length < sorted.length
      ? `Showing ${shown.length} of ${sorted.length} sets. Open the Territory tab for the complete list.`
      : "Location(s) lists the home account for this set's tags. Full tag detail is in the Territory tab.";
  text(note, L, Math.min(noteY, PH - 22), { size: 5.8, color: MUTED });

  addFooters(doc);
  return doc;
}

export default function ExportConsignedInventoryPDF({ consignedSets }) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = () => {
    setIsGenerating(true);
    setTimeout(() => {
      try {
        const doc = buildReport(consignedSets);
        doc.save(getFilename("consignment-inventory"));
      } finally {
        setIsGenerating(false);
      }
    }, 50);
  };

  return (
    <Button
      onClick={handleGenerate}
      disabled={isGenerating || consignedSets.length === 0}
      variant="outline"
      className="min-h-[44px] whitespace-nowrap"
    >
      {isGenerating ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Download className="w-4 h-4 mr-1" />}
      Export PDF
    </Button>
  );
}