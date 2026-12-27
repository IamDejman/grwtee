import { NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { TERMS, TERMS_TITLE, TERMS_UPDATED } from "@/lib/terms";
import { formatDate } from "@/lib/utils";
import { drawWordmark } from "@/lib/wordmark-pdf";

export async function GET() {
  try {
    // Create a new PDF document
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4"
    });

    // Set margins
    const margin = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const maxWidth = pageWidth - 2 * margin;
    let yPos = margin;

    // Helper function to add text with word wrapping
    const addText = (text: string, fontSize: number, color: string | number[], isBold = false, isUnderline = false) => {
      doc.setFontSize(fontSize);
      if (Array.isArray(color)) {
        doc.setTextColor(color[0], color[1], color[2]);
      } else {
        doc.setTextColor(color);
      }
      if (isBold) {
        doc.setFont("helvetica", "bold");
      } else {
        doc.setFont("helvetica", "normal");
      }
      
      const lines = doc.splitTextToSize(text, maxWidth);
      
      // Check if we need a new page
      if (yPos + (lines.length * fontSize * 0.4) > pageHeight - margin) {
        doc.addPage();
        yPos = margin;
      }
      
      lines.forEach((line: string) => {
        if (isUnderline) {
          const textWidth = doc.getTextWidth(line);
          doc.text(line, margin, yPos);
          doc.setLineWidth(0.5);
          doc.line(margin, yPos + 1, margin + textWidth, yPos + 1);
        } else {
          // The name is drawn as the wordmark, in the room the typed word takes. jsPDF's
          // widths are rounded, so the words around it are placed one by one.
          const words = line.includes("GRWTEE") ? line.split(/( |GRWTEE)/).filter(Boolean) : [line];
          let x = margin;
          for (const word of words) {
            const width = doc.getTextWidth(word);
            if (word === "GRWTEE") {
              doc.setFillColor(doc.getTextColor());
              drawWordmark(doc, x, yPos, width);
            } else {
              doc.text(word, x, yPos);
            }
            x += width;
          }
        }
        yPos += fontSize * 0.4;
      });
      
      yPos += 2; // Add spacing after text
    };

    // Title
    addText(TERMS_TITLE, 20, [74, 35, 90], true);
    yPos += 5;

    // Subtitle
    addText("GRWTEE (Get Ready With Tee)", 14, [13, 115, 119], false);
    yPos += 8;

    TERMS.forEach(({ title, blocks }, index) => {
      // Keep a heading with the text that follows it
      if (yPos > pageHeight - margin - 25) {
        doc.addPage();
        yPos = margin;
      }
      addText(`${index + 1}. ${title}`, 12, [91, 44, 111], true, true);
      blocks.flat().forEach((text) => addText(text, 10, [0, 0, 0]));
      yPos += 3;
    });

    // Footer
    doc.setFontSize(8);
    doc.setTextColor(102, 102, 102);
    doc.setFont("helvetica", "normal");
    
    const footerY = pageHeight - margin;
    if (yPos > footerY - 14) doc.addPage();
    doc.text(`Last Updated: ${formatDate(TERMS_UPDATED)}`, margin, footerY - 10);
    doc.text("Contact for Questions: book@grwtee.com", margin, footerY - 6);
    doc.text(`Website: ${process.env.NEXT_PUBLIC_SITE_URL || "https://grwtee.com"}`, margin, footerY - 2);

    // Generate PDF buffer
    const pdfOutput = doc.output("arraybuffer");
    const pdfBuffer = Buffer.from(pdfOutput);

    // Return PDF as download
    return new NextResponse(pdfBuffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="grwtee-terms-and-conditions.pdf"',
        "Content-Length": pdfBuffer.length.toString()
      }
    });
  } catch (error) {
    console.error("Error generating PDF:", error);
    return NextResponse.json(
      { 
        error: "Failed to generate PDF", 
        details: error instanceof Error ? error.message : "Unknown error" 
      },
      { status: 500 }
    );
  }
}
