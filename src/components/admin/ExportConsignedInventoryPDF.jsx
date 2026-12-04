import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getFilename } from "@/lib/pdfUtils";
import { buildConsignedInventoryPDF } from "@/lib/buildConsignedInventoryPDF";

export default function ExportConsignedInventoryPDF({ consignedSets = [] }) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError("");
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const doc = buildConsignedInventoryPDF(consignedSets);
      await doc.save(getFilename("consignment-inventory"), { returnPromise: true });
    } catch (exportError) {
      setError(exportError.message || "Could not export inventory. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-1">
      <Button onClick={handleGenerate} disabled={isGenerating || consignedSets.length === 0}
        aria-busy={isGenerating} variant="outline" className="min-h-[44px] whitespace-nowrap">
        {isGenerating ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Download className="w-4 h-4 mr-1" />}
        {isGenerating ? "Exporting..." : "Export PDF"}
      </Button>
      {error && <p role="alert" className="max-w-xs text-xs text-destructive">{error}</p>}
    </div>
  );
}