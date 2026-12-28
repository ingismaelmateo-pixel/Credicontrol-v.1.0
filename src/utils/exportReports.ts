import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile, { type CellObject, type FileContent, type Row, type Sheet } from 'write-excel-file/browser';

export interface ExportTableColumn {
  header: string;
  key: string;
}

export interface ExportSummaryItem {
  label: string;
  value: string;
}

export function exportReportToPdf(
  title: string,
  subtitle: string,
  columns: ExportTableColumn[],
  rows: Record<string, string | number>[],
  filename: string,
  summaryItems: ExportSummaryItem[] = [],
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(`CrediControl — ${title}`, 36, 28);
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${subtitle} · Generado: ${new Date().toLocaleDateString('es-DO')}`, 36, 47);

  let tableStartY = 82;
  if (summaryItems.length > 0) {
    const colWidth = (pageWidth - 72) / Math.min(4, summaryItems.length);
    summaryItems.slice(0, 4).forEach((item, idx) => {
      const x = 36 + idx * colWidth;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, 76, colWidth - 8, 42, 4, 4, 'FD');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, x + 10, 92);
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(item.value, x + 10, 108);
    });
    tableStartY = 132;
  }

  autoTable(doc, {
    startY: tableStartY,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) => columns.map((c) => String(row[c.key] ?? ''))),
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [30, 58, 95],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36 },
  });

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  doc.save(safeName);
}

function toSafeExcelCell(raw: string | number | undefined): CellObject {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { value: raw, type: Number };
  }
  const str = String(raw ?? '');
  // Neutralize CSV/Excel formula injection characters on untrusted strings
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return { value: safeStr, type: String };
}

export async function exportReportToExcel(
  sheetName: string,
  columns: ExportTableColumn[],
  rows: Record<string, string | number>[],
  filename: string,
  summaryItems: ExportSummaryItem[] = [],
): Promise<void> {
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const mainSheetData: Row[] = [
    columns.map((c) => ({
      value: c.header,
      type: String,
      fontWeight: 'bold' as const,
      backgroundColor: '#1E3A5F',
      textColor: '#FFFFFF',
    })),
    ...rows.map((row) => columns.map((c) => toSafeExcelCell(row[c.key]))),
  ];

  const sheets: Sheet<FileContent>[] = [
    {
      sheet: sheetName.slice(0, 31) || 'Reporte',
      data: mainSheetData,
      columns: columns.map(() => ({ width: 22 })),
    },
  ];

  if (summaryItems.length > 0) {
    const summaryData: Row[] = [
      [
        {
          value: 'Indicador',
          type: String,
          fontWeight: 'bold' as const,
          backgroundColor: '#0F172A',
          textColor: '#FFFFFF',
        },
        {
          value: 'Valor',
          type: String,
          fontWeight: 'bold' as const,
          backgroundColor: '#0F172A',
          textColor: '#FFFFFF',
        },
      ],
      ...summaryItems.map((item) => [toSafeExcelCell(item.label), toSafeExcelCell(item.value)]),
    ];
    sheets.push({
      sheet: 'Resumen',
      data: summaryData,
      columns: [{ width: 32 }, { width: 24 }],
    });
  }

  await writeXlsxFile(sheets).toFile(safeName);
}

export function exportBackupJson(payload: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
