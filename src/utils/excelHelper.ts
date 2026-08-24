import * as XLSX from 'xlsx';
import { Transaction, Project, AccountCategory } from '../types';
import { parseArgentineNumber, parseToISO } from './formatters';

export interface ParsedRowResult {
  date: string;
  concept: string;
  type: 'ingreso' | 'egreso';
  categoryName: string;
  amountARS: number;
  exchangeRate: number;
  amountUSD: number;
  payerOrRecipient?: string;
  paymentMethod?: string;
  notes?: string;
  isValid: boolean;
  errors: string[];
}

/**
 * Downloads a sample Excel template for construction accounting
 */
export const downloadExcelTemplate = () => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Plantilla Unificada de Movimientos
  const templateData = [
    {
      'Fecha (DD/MM/AAAA)': '15/10/2021',
      'Tipo (Ingreso/Egreso)': 'Ingreso',
      'Rubro / Cuenta': 'Venta de Divisas (u$s)',
      'Concepto / Detalle': 'Aporte Mily y Fer (vta. u$s 4.400 t.c. 175,50)',
      'Monto en Pesos ($)': 772200,
      'Tipo de Cambio (t.c.)': 175.50,
      'Monto en Dólares (u$s)': 4400,
      'Cliente / Proveedor': 'Mily y Fer',
      'Medio de Pago': 'Transferencia',
      'Estado': 'Pagado',
    },
    {
      'Fecha (DD/MM/AAAA)': '09/11/2021',
      'Tipo (Ingreso/Egreso)': 'Egreso',
      'Rubro / Cuenta': 'Mano de Obra (M.O.)',
      'Concepto / Detalle': 'Walter M.O. y materiales c/mat y filtros / presupuesto $700.000',
      'Monto en Pesos ($)': 420000,
      'Tipo de Cambio (t.c.)': 146.00,
      'Monto en Dólares (u$s)': 2876.71,
      'Cliente / Proveedor': 'Walter Contratista',
      'Medio de Pago': 'Efectivo',
      'Estado': 'Pagado',
    },
    {
      'Fecha (DD/MM/AAAA)': '19/10/2021',
      'Tipo (Ingreso/Egreso)': 'Egreso',
      'Rubro / Cuenta': 'Materiales y Acopios',
      'Concepto / Detalle': 'Acopio Rogelio Fioce Techista M.O. y materiales s/presupuesto $590.000',
      'Monto en Pesos ($)': 490000,
      'Tipo de Cambio (t.c.)': 175.50,
      'Monto en Dólares (u$s)': 2792.02,
      'Cliente / Proveedor': 'Rogelio Fioce Techista',
      'Medio de Pago': 'Transferencia',
      'Estado': 'Pagado',
    },
    {
      'Fecha (DD/MM/AAAA)': '14/11/2021',
      'Tipo (Ingreso/Egreso)': 'Egreso',
      'Rubro / Cuenta': 'Honorarios y Dirección de Obra',
      'Concepto / Detalle': 'Pago Honorarios Emanuel Lizarraga anticipo 10% s/presupuesto u$s 450',
      'Monto en Pesos ($)': 67500,
      'Tipo de Cambio (t.c.)': 150.00,
      'Monto en Dólares (u$s)': 450,
      'Cliente / Proveedor': 'Arq. Emanuel Lizarraga',
      'Medio de Pago': 'Transferencia',
      'Estado': 'Pagado',
    },
    {
      'Fecha (DD/MM/AAAA)': '13/08/2021',
      'Tipo (Ingreso/Egreso)': 'Egreso',
      'Rubro / Cuenta': 'Logística, Fletes y Volquetes',
      'Concepto / Detalle': 'Pago 7 volquetes',
      'Monto en Pesos ($)': 38500,
      'Tipo de Cambio (t.c.)': 178.00,
      'Monto en Dólares (u$s)': 216.29,
      'Cliente / Proveedor': 'Volquetes del Sur',
      'Medio de Pago': 'Efectivo',
      'Estado': 'Pagado',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(templateData);
  // Column widths
  ws['!cols'] = [
    { wch: 15 },
    { wch: 15 },
    { wch: 25 },
    { wch: 45 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
  XLSX.writeFile(wb, 'Plantilla_Control_Financiero_Obra.xlsx');
};

/**
 * Helper to normalize string for comparison (removes accents, lowercase, trim)
 */
const normalizeText = (text: any): string => {
  if (text === undefined || text === null) return '';
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

/**
 * Parses an Excel or CSV file buffer
 */
export const parseUploadedFile = (
  data: ArrayBuffer,
  defaultCategories: AccountCategory[] = []
): ParsedRowResult[] => {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(data, { type: 'array', cellDates: true });
  } catch (e: any) {
    throw new Error('No se pudo abrir el archivo Excel. Verifica que no esté dañado.');
  }

  if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('El archivo Excel no contiene ninguna hoja válida.');
  }

  const results: ParsedRowResult[] = [];

  // Iterate over all sheets in the workbook (or first valid ones)
  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    // Convert to 2D array of strings/numbers
    const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false });
    if (!rawRows || rawRows.length < 2) continue;

    // Infer sheet context if sheet is named e.g. "Ingresos", "Mano de Obra", "Materiales"
    const normSheetName = normalizeText(sheetName);
    const sheetIsIncome = normSheetName.includes('ingreso') || normSheetName.includes('origen') || normSheetName.includes('aporte') || normSheetName.includes('venta');

    // Look for header row index (looking for terms like Fecha, Concepto, Detalle, Monto, tc, u$s)
    let headerIndex = -1;
    for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
      const row = rawRows[i];
      if (Array.isArray(row)) {
        const rowStr = row.map(c => normalizeText(c)).join(' ');
        if (
          rowStr.includes('fecha') || 
          rowStr.includes('concepto') || 
          rowStr.includes('detalle') || 
          rowStr.includes('descripcion') || 
          rowStr.includes('monto') || 
          rowStr.includes('importe') ||
          rowStr.includes('origen')
        ) {
          headerIndex = i;
          break;
        }
      }
    }

    if (headerIndex === -1) {
      // Fallback: assume header is row 0 if row 0 has at least 2 columns
      headerIndex = 0;
    }

    const headerRow = rawRows[headerIndex];
    if (!Array.isArray(headerRow)) continue;

    const headers = headerRow.map((h: any) => normalizeText(h));

    // Safe column finder function
    const getColIdx = (keywords: string[]) => {
      const normKeywords = keywords.map(k => normalizeText(k));
      return headers.findIndex((h: string) => {
        if (!h) return false;
        return normKeywords.some(k => h.includes(k));
      });
    };

    const fechaIdx = getColIdx(['fecha', 'date', 'dia', 'fec']);
    const tipoIdx = getColIdx(['tipo', 'origen', 'aplicacion', 'movimiento']);
    const rubroIdx = getColIdx(['rubro', 'cuenta', 'categoria', 'subrubro', 'item']);
    const conceptoIdx = getColIdx(['concepto', 'detalle', 'descripcion', 'proveedor / detalle', 'observacion', 'motivo', 'gasto']);
    const montoARSIdx = getColIdx(['monto $', 'monto pesos', 'pesos', 'monto ($)', 'importe ($)', 'total ($)', 'ars', '$', 'monto', 'importe', 'subtotal', 'total']);
    const tcIdx = getColIdx(['t.c', 'tc', 'tipo de cambio', 'cambio', 'cotizacion', 't/c', 't.c.']);
    const montoUSDIdx = getColIdx(['u$s', 'usd', 'monto u$s', 'monto usd', 'dolares', 'dolares (u$s)', 'dolares (usd)', 'u$d', 'us$']);
    const provIdx = getColIdx(['proveedor', 'cliente', 'destinatario', 'pagado a', 'aportante', 'beneficiario']);
    const medioIdx = getColIdx(['medio', 'forma de pago', 'pago', 'cuenta bancaria', 'canal']);

    for (let i = headerIndex + 1; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || !Array.isArray(row) || row.length === 0) continue;

      const errors: string[] = [];

      // Extract concept/detail
      let conceptRaw = '';
      if (conceptoIdx !== -1 && row[conceptoIdx] !== undefined) {
        conceptRaw = row[conceptoIdx];
      } else if (rubroIdx !== -1 && row[rubroIdx] !== undefined) {
        conceptRaw = row[rubroIdx];
      } else if (row[1] !== undefined) {
        conceptRaw = row[1];
      } else if (row[0] !== undefined) {
        conceptRaw = row[0];
      }

      const concept = String(conceptRaw || '').trim();
      if (!concept) continue; // Skip empty concept lines

      // Ignore summary / total rows
      const normConcept = normalizeText(concept);
      if (normConcept === 'total' || normConcept === 'totales' || normConcept === 'subtotal' || normConcept === 'saldo' || normConcept.startsWith('total ')) {
        continue;
      }

      // Extract date safely
      const dateRaw = fechaIdx !== -1 ? row[fechaIdx] : row[0];
      const date = parseToISO(dateRaw);

      // Extract type & category
      let type: 'ingreso' | 'egreso' = sheetIsIncome ? 'ingreso' : 'egreso';
      const typeRaw = tipoIdx !== -1 ? normalizeText(row[tipoIdx]) : '';
      let categoryName = rubroIdx !== -1 && row[rubroIdx] !== undefined ? String(row[rubroIdx]).trim() : '';

      if (
        typeRaw.includes('ingreso') || 
        typeRaw.includes('origen') || 
        typeRaw.includes('aporte') || 
        normConcept.includes('aporte') || 
        normConcept.includes('vta. u$s') ||
        normConcept.includes('venta divisas') ||
        normConcept.includes('cobro')
      ) {
        type = 'ingreso';
      } else if (typeRaw.includes('egreso') || typeRaw.includes('aplicacion') || typeRaw.includes('gasto') || typeRaw.includes('pago')) {
        type = 'egreso';
      }

      // Guess category from concept or sheet name if not provided
      if (!categoryName) {
        const lowerC = normConcept;
        if (normSheetName.includes('mano de obra') || normSheetName.includes('m.o')) {
          categoryName = 'Mano de Obra (M.O.)';
        } else if (normSheetName.includes('material')) {
          categoryName = 'Materiales y Acopios';
        } else if (type === 'ingreso') {
          if (lowerC.includes('vta') || lowerC.includes('u$s') || lowerC.includes('dolar') || lowerC.includes('divisa')) {
            categoryName = 'Venta de Divisas (u$s)';
          } else if (lowerC.includes('tarjeta')) {
            categoryName = 'Pagos con Tarjeta / Terceros';
          } else {
            categoryName = 'Aporte de Propietarios / Socios';
          }
        } else {
          if (lowerC.includes('m.o') || lowerC.includes('mano de obra') || lowerC.includes('demolicion') || lowerC.includes('albanil') || lowerC.includes('plomer') || lowerC.includes('techista') || lowerC.includes('electric')) {
            categoryName = 'Mano de Obra (M.O.)';
          } else if (lowerC.includes('acopio') || lowerC.includes('material') || lowerC.includes('ceramica') || lowerC.includes('abertura') || lowerC.includes('caldera') || lowerC.includes('canilla') || lowerC.includes('cemento') || lowerC.includes('hierro') || lowerC.includes('pintura')) {
            categoryName = 'Materiales y Acopios';
          } else if (lowerC.includes('honorarios') || lowerC.includes('direccion') || lowerC.includes('arq') || lowerC.includes('ing.')) {
            categoryName = 'Honorarios y Dirección de Obra';
          } else if (lowerC.includes('derechos') || lowerC.includes('visado') || lowerC.includes('permiso') || lowerC.includes('plano') || lowerC.includes('tasa') || lowerC.includes('municipal')) {
            categoryName = 'Derechos de Construcción y Tasas';
          } else if (lowerC.includes('volquete') || lowerC.includes('flete') || lowerC.includes('transporte') || lowerC.includes('logistica')) {
            categoryName = 'Logística, Fletes y Volquetes';
          } else {
            categoryName = 'Gastos Generales de Obra';
          }
        }
      }

      // Parse amounts & exchange rate
      let amountARS = montoARSIdx !== -1 && row[montoARSIdx] !== undefined ? parseArgentineNumber(row[montoARSIdx]) : 0;
      let exchangeRate = tcIdx !== -1 && row[tcIdx] !== undefined ? parseArgentineNumber(row[tcIdx]) : 0;
      let amountUSD = montoUSDIdx !== -1 && row[montoUSDIdx] !== undefined ? parseArgentineNumber(row[montoUSDIdx]) : 0;

      // Smart auto-calculation if one of the 3 values is missing
      if (amountARS > 0 && exchangeRate > 0 && amountUSD === 0) {
        amountUSD = Math.round((amountARS / exchangeRate) * 100) / 100;
      } else if (amountUSD > 0 && exchangeRate > 0 && amountARS === 0) {
        amountARS = Math.round(amountUSD * exchangeRate * 100) / 100;
      } else if (amountARS > 0 && amountUSD > 0 && exchangeRate === 0) {
        exchangeRate = Math.round((amountARS / amountUSD) * 100) / 100;
      }

      // Default exchange rate fallback if none provided
      if (exchangeRate <= 0) {
        exchangeRate = 1;
      }

      if (amountARS <= 0 && amountUSD <= 0) {
        errors.push('El monto en pesos o dólares debe ser mayor a 0');
      }

      const payerOrRecipient = provIdx !== -1 && row[provIdx] !== undefined ? String(row[provIdx]).trim() : '';
      const paymentMethod = medioIdx !== -1 && row[medioIdx] !== undefined ? String(row[medioIdx]).trim() : 'Transferencia';

      results.push({
        date,
        concept,
        type,
        categoryName,
        amountARS,
        exchangeRate: exchangeRate || 1,
        amountUSD,
        payerOrRecipient,
        paymentMethod,
        isValid: errors.length === 0,
        errors,
      });
    }
  }

  return results;
};

/**
 * Export current transactions list to Excel
 */
export const exportTransactionsToExcel = (
  transactions: Transaction[],
  projects: Project[],
  categories: AccountCategory[],
  fileName = 'Grupo_Simetris_Control_Financiero.xlsx'
) => {
  const wb = XLSX.utils.book_new();

  const dataRows = transactions.map((t, idx) => {
    const project = projects.find(p => p.id === t.projectId);
    const category = categories.find(c => c.id === t.categoryId);

    return {
      'N°': idx + 1,
      'Fecha': t.date,
      'Obra': project ? project.name : t.projectId,
      'Tipo': t.type === 'ingreso' ? 'Origen de Fondos (Ingreso)' : 'Aplicación de Fondos (Egreso)',
      'Rubro / Cuenta': category ? category.name : 'Sin categorizar',
      'Concepto': t.concept,
      'Monto $ (ARS)': t.amountARS,
      'Tipo de Cambio (t.c.)': t.exchangeRate,
      'Monto u$s (USD)': t.amountUSD,
      'Destinatario / Pagador': t.payerOrRecipient || '-',
      'Medio de Pago': t.paymentMethod || 'Transferencia',
      'Estado': t.status || 'pagado',
    };
  });

  const ws = XLSX.utils.json_to_sheet(dataRows);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 12 },
    { wch: 28 },
    { wch: 26 },
    { wch: 28 },
    { wch: 45 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 24 },
    { wch: 16 },
    { wch: 12 },
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
  XLSX.writeFile(wb, fileName);
};
