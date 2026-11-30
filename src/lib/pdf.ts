import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

/**
 * Generates a PDF receipt from a DOM element.
 * Uses html-to-image so the browser's native text-shaping engine renders
 * both Khmer Unicode (Noto Sans Khmer) and English (Inter) accurately.
 */
export async function downloadReceiptElementAsPdf(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const dataUrl = await toPng(element, {
    quality: 1.0,
    pixelRatio: 2,
    backgroundColor: '#ffffff',
  });

  const widthPx = element.offsetWidth;
  const heightPx = element.offsetHeight;

  // Create a custom-sized portrait PDF matching the receipt aspect ratio
  const pdfWidthMm = 105; // A6 width (105mm) for mobile ticket receipt
  const pdfHeightMm = Math.max(148, Math.round((heightPx / widthPx) * pdfWidthMm));

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pdfWidthMm, pdfHeightMm],
  });

  pdf.addImage(dataUrl, 'PNG', 0, 0, pdfWidthMm, pdfHeightMm);
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

