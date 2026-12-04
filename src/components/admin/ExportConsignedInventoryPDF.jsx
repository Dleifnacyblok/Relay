import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createDoc, addReportHeader, addFooters, getNow, getFilename } from "@/lib/pdfUtils";

const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const FAINT = [148, 163, 184];
const RED = [185, 38, 58];

const BASE = {
  nameFont: 8.4,
  nameLine: 4.6,
  noteFont: 6.6,
  noteLine: 3.2,
  tagFont: 6.9,
  tagLine: 3.5,
  entryGap: 4.5,
  setGap: 1.9,
};

const entriesOf = (cs) => {
  const tags = cs.tagNumbers || [];
  const homes = cs.homeAccounts || [];
  return tags.map((t, i) => ({ tag: String(t || "—"), loc: (homes[i] || "").trim() }));
};

// Flows tag entries across lines, returning the y of the last line used.
function flowTags(doc, entries, { x, width, y, fs, lineH, entryGap, dry }) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fs);
  let cx = x;
  let cy = y;
  entries.forEach((e) => {
    const locStr = e.loc ? ` - ${e.loc}` : " - no location";
    const tagW = doc.getTextWidth(e.tag);
    const locW = doc.getTextWidth(locStr);
    if (cx > x && cx + tagW + locW > x + width) {
      cx = x;
      cy += lineH;
    }
    if (!dry) {
      doc.setTextColor(...INK);
      doc.text(e.tag, cx, cy);
      doc.setTextColor(...(e.loc ? MUTED : RED));
      doc.text(locStr, cx + tagW, cy);
    }
    cx += tagW + locW + entryGap;
  });
  return cy;
}

function neededHeight(doc, sets, { width, tagFont, tagLine, entryGap, nameLine, noteLine, setGap }) {
  let total = 0;
  for (const cs of sets) {
    total += nameLine + (cs.notes ? noteLine : 0);
    const entries = entriesOf(cs);
    if (entries.length === 0) {
      total += tagLine + setGap;
      continue;
    }
    const lastY = flowTags(doc, entries, { x: 0, width, y: 0, fs: tagFont, lineH: tagLine, entryGap, dry: true });
    total += lastY + tagLine + setGap;
  }
  return total;
}

function drawManufacturer(doc, { sets, mfr, pageWidth, margin, startY }) {
  const colX = margin + 3;
  const width = pageWidth - margin * 2 - 3;
  const mfrTagCount = sets.reduce((s, cs) => s + (cs.tagNumbers || []).length, 0);

  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(mfr, colX, startY);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(MUTED);
  doc.text(`${sets.length} set${sets.length !== 1 ? "s" : ""}  |  ${mfrTagCount} tag${mfrTagCount !== 1 ? "s" : ""}`, pageWidth - margin, startY, {
    align: "right",
  });

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(colX, startY + 2.5, pageWidth - margin, startY + 2.5);

  const contentTop = startY + 9;
  const available = 278 - contentTop;

  // Shrink spacing/type just enough so every set of this manufacturer stays on this page
  const needed = neededHeight(doc, sets, { width, ...BASE });
  const scale = Number.isFinite(needed) && needed > 0
    ? Math.min(1, Math.max(0.66, available / needed))
    : 1;

  const m = {
    nameFont: BASE.nameFont * scale,
    nameLine: BASE.nameLine * Math.max(scale, 0.8),
    noteFont: BASE.noteFont * scale,
    noteLine: BASE.noteLine * Math.max(scale, 0.8),
    tagFont: BASE.tagFont * scale,
    tagLine: BASE.tagLine * Math.max(scale, 0.8),
    entryGap: BASE.entryGap * scale,
    setGap: BASE.setGap * scale,
  };

  let y = contentTop + m.nameLine;

  for (const cs of sets) {
    doc.setFontSize(m.nameFont);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...INK);
    doc.text((cs.setName || "Unnamed Set").substring(0, 60), colX, y);

    if (cs.setId) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(m.nameFont - 1.1);
      doc.setTextColor(...FAINT);
      doc.text(cs.setId, pageWidth - margin, y, { align: "right" });
    }
    y += m.nameLine;

    if (cs.notes) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(m.noteFont);
      doc.setTextColor(...FAINT);
      doc.text(`Notes: ${cs.notes}`.substring(0, 130), colX, y);
      y += m.noteLine;
    }

    const entries = entriesOf(cs);
    if (entries.length === 0) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(m.tagFont);
      doc.setTextColor(...FAINT);
      doc.text("No tags assigned", colX + 1, y);
      y += m.tagLine;
    } else {
      const lastY = flowTags(doc, entries, {
        x: colX + 1,
        width,
        y,
        fs: m.tagFont,
        lineH: m.tagLine,
        entryGap: m.entryGap,
        dry: false,
      });
      y = lastY + m.tagLine;
    }

    y += m.setGap;
  }

  return y;
}

export default function ExportConsignedInventoryPDF({ consignedSets }) {
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = () => {
    setIsGenerating(true);
    setTimeout(() => {
      try {
        const totalTags = consignedSets.reduce((sum, cs) => sum + (cs.tagNumbers || []).length, 0);
        const { doc, pageWidth, margin } = createDoc();
        let y = addReportHeader(doc, {
          pageWidth,
          margin,
          title: "Consignment Inventory Report",
          subtitle: "Relay Loaner Manager",
          generated: getNow(),
          total: `${consignedSets.length} set${consignedSets.length !== 1 ? "s" : ""}  |  ${totalTags} tag${totalTags !== 1 ? "s" : ""}`,
          totalCount: consignedSets.length,
        });

        // Group sets by manufacturer, Globus first then Nuvasive
        const mfrOrder = ["Globus", "Nuvasive"];
        const grouped = {};
        for (const cs of consignedSets) {
          const mfr = cs.manufacturer || "Other";
          if (!grouped[mfr]) grouped[mfr] = [];
          grouped[mfr].push(cs);
        }
        const mfrKeys = [...mfrOrder.filter((m) => grouped[m]), ...Object.keys(grouped).filter((m) => !mfrOrder.includes(m))];

        let isFirstMfr = true;
        for (const mfr of mfrKeys) {
          if (!isFirstMfr) {
            doc.addPage();
            y = 20;
          }
          y = drawManufacturer(doc, {
            sets: grouped[mfr],
            mfr,
            pageWidth,
            margin,
            startY: y,
          });
          isFirstMfr = false;
        }

        addFooters(doc);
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