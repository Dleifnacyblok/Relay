import { jsPDF } from "jspdf";
import { drawInventoryBlocks, fitInventoryPage, INVENTORY_INK } from "@/lib/consignmentPdfLayout";

const MANUFACTURERS = ["Globus", "Nuvasive"];
const clean = (value) => String(value ?? "").trim();

function normalizeSet(set) {
  const manufacturer = MANUFACTURERS.find((name) => name.toLowerCase() === clean(set.manufacturer).toLowerCase());
  const setName = clean(set.setName) || "Unnamed Set";
  if (!manufacturer) throw new Error(`Choose Globus or Nuvasive for "${setName}" before exporting.`);
  const tags = Array.isArray(set.tagNumbers) ? set.tagNumbers : [];
  const homes = Array.isArray(set.homeAccounts) ? set.homeAccounts : [];
  return {
    manufacturer, setName, setId: clean(set.setId), notes: clean(set.notes),
    entries: tags.map((tag, index) => ({ tag: clean(tag) || "(blank tag)", location: clean(homes[index]) })),
  };
}

function drawPageHeader(doc, manufacturer, sets, width, margin, generated) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(INVENTORY_INK);
  doc.text("Consignment Inventory Report", margin, 17);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor("#64748b");
  doc.text(`Relay Loaner Manager  |  Generated: ${generated}`, margin, 24);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(INVENTORY_INK);
  doc.text(manufacturer, margin, 35);
  const tags = sets.reduce((total, set) => total + set.entries.length, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor("#64748b");
  doc.text(`${sets.length} sets  |  ${tags} tags`, width - margin, 35, { align: "right" });
  doc.setDrawColor("#cbd5e1");
  doc.setLineWidth(0.4);
  doc.line(margin, 39, width - margin, 39);
}

export function buildConsignedInventoryPDF(consignedSets) {
  const sets = consignedSets.map(normalizeSet);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentTop = 44;
  const contentWidth = pageWidth - margin * 2;
  const contentBottom = pageHeight - 18;
  const generated = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  doc.setProperties({ title: "Territory Consignment Inventory", subject: "Globus and Nuvasive set details", author: "Relay Loaner Manager" });

  MANUFACTURERS.forEach((manufacturer, index) => {
    if (index > 0) doc.addPage();
    const group = sets.filter((set) => set.manufacturer === manufacturer);
    drawPageHeader(doc, manufacturer, group, pageWidth, margin, generated);
    if (group.length) {
      const { blocks } = fitInventoryPage(doc, group, contentWidth, contentBottom - contentTop);
      drawInventoryBlocks(doc, blocks, margin, contentTop, contentWidth);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor("#64748b");
      doc.text(`No ${manufacturer} sets in this export.`, margin, contentTop + 5);
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor("#94a3b8");
    doc.text("Relay Loaner Manager", margin, pageHeight - 8);
    doc.text(`Page ${index + 1} of 2`, pageWidth - margin, pageHeight - 8, { align: "right" });
  });
  return doc;
}