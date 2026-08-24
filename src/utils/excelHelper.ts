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
 * Parses an Excel or CSV file buffer
 */
export const parseUploadedFile = (
  data: ArrayBuffer,
  defaultCategories: AccountCategory[]
): ParsedRowResult[] => {
  const workbook = XLSX.read(data, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  // Convert to array of objects or 2D array
  const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false });
  if (!rawRows || rawRows.length < 2) return [];

  const results: ParsedRowResult[] = [];

  // Look for header row index (looking for terms like Fecha, Concepto, Monto, tc, u$s)
  let headerIndex = 0;
  for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
    const row = rawRows[i];
    if (Array.isArray(row)) {
      const rowStr = row.join(' ').toLowerCase();
      if (rowStr.includes('fecha') || rowStr.includes('concepto') || rowStr.includes('monto') || rowStr.includes('origen')) {
        headerIndex = i;
        break;
      }
    }
  }

  const headers = (rawRows[headerIndex] || []).map((h: any) => String(h || '').trim().toLowerCase());

  // Find column indices
  const getColIdx = (keywords: string[]) => {
    return headers.findIndex((h: string) => keywords.some(k => h.includes(k)));
  };

  const fechaIdx = getColIdx(['fecha']);
  const tipoIdx = getColIdx(['tipo', 'origen', 'aplicacion']);
  const rubroIdx = getColIdx(['rubro', 'cuenta', 'categoria']);
  const conceptoIdx = getColIdx(['concepto', 'detalle', 'descripcion']);
  const montoARSIdx = getColIdx(['monto $', 'pesos', 'monto', '$']);
  const tcIdx = getColIdx(['t.c', 'tc', 'tipo de cambio', 'cambio']);
  const montoUSDIdx = getColIdx(['u$s', 'usd', 'dolares', 'dólares']);
  const provIdx = getColIdx(['proveedor', 'cliente', 'destinatario', 'pagado a', 'aportante']);
  const medioIdx = getColIdx(['medio', 'forma de pago', 'pago']);

  for (let i = headerIndex + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!row || !Array.isArray(row) || row.length === 0) continue;

    const errors: string[] = [];

    // Extract concept
    const conceptRaw = conceptoIdx !== -1 ? row[conceptoIdx] : row[1] || '';
    const concept = String(conceptRaw || '').trim();
    if (!concept) continue; // Skip completely empty concept lines

    // Extract date
    const dateRaw = fechaIdx !== -1 ? row[fechaIdx] : row[0];
    const date = parseToISO(String(dateRaw || ''));

    // Extract type & category
    let type: 'ingreso' | 'egreso' = 'egreso';
    let typeRaw = tipoIdx !== -1 ? String(row[tipoIdx] || '').toLowerCase() : '';
    let categoryName = rubroIdx !== -1 ? String(row[rubroIdx] || '').trim() : '';

    if (typeRaw.includes('ingreso') || typeRaw.includes('origen') || typeRaw.includes('aporte') || concept.toLowerCase().includes('aporte') || concept.toLowerCase().includes('vta. u$s')) {
      type = 'ingreso';
    } else {
      type = 'egreso';
    }

    // Guess category from concept if not provided
    if (!categoryName) {
      const lowerC = concept.toLowerCase();
      if (type === 'ingreso') {
        if (lowerC.includes('vta') || lowerC.includes('u$s') || lowerC.includes('dolar')) {
          categoryName = 'Venta de Divisas (u$s)';
        } else if (lowerC.includes('tarjeta')) {
          categoryName = 'Pagos con Tarjeta / Terceros';
        } else {
          categoryName = 'Aporte de Propietarios / Socios';
        }
      } else {
        if (lowerC.includes('m.o') || lowerC.includes('mano de obra') || lowerC.includes('demolicion') || lowerC.includes('albanileria') || lowerC.includes('plomer') || lowerC.includes('techista')) {
          categoryName = 'Mano de Obra (M.O.)';
        } else if (lowerC.includes('acopio') || lowerC.includes('material') || lowerC.includes('ceramica') || lowerC.includes('abertura') || lowerC.includes('caldera') || lowerC.includes('canilla')) {
          categoryName = 'Materiales y Acopios';
        } else if (lowerC.includes('honorarios') || lowerC.includes('direccion') || lowerC.includes('arq')) {
          categoryName = 'Honorarios y Dirección de Obra';
        } else if (lowerC.includes('derechos') || lowerC.includes('visado') || lowerC.includes('permiso') || lowerC.includes('plano')) {
          categoryName = 'Derechos de Construcción y Tasas';
        } else if (lowerC.includes('volquete') || lowerC.includes('flete') || lowerC.includes('transporte')) {
          categoryName = 'Logística, Fletes y Volquetes';
        } else {
          categoryName = 'Gastos Generales de Obra';
        }
      }
    }

    // Parse amounts & exchange rate
    let amountARS = montoARSIdx !== -1 ? parseArgentineNumber(row[montoARSIdx]) : 0;
    let exchangeRate = tcIdx !== -1 ? parseArgentineNumber(row[tcIdx]) : 0;
    let amountUSD = montoUSDIdx !== -1 ? parseArgentineNumber(row[montoUSDIdx]) : 0;

    // Smart auto-calculation if one of the 3 is missing
    if (amountARS > 0 && exchangeRate > 0 && amountUSD === 0) {
      amountUSD = Math.round((amountARS / exchangeRate) * 100) / 100;
    } else if (amountUSD > 0 && exchangeRate > 0 && amountARS === 0) {
      amountARS = Math.round(amountUSD * exchangeRate * 100) / 100;
    } else if (amountARS > 0 && amountUSD > 0 && exchangeRate === 0) {
      exchangeRate = Math.round((amountARS / amountUSD) * 100) / 100;
    }

    if (amountARS <= 0 && amountUSD <= 0) {
      errors.push('El monto en pesos o dólares debe ser mayor a 0');
    }

    const payerOrRecipient = provIdx !== -1 && row[provIdx] ? String(row[provIdx]).trim() : '';
    const paymentMethod = medioIdx !== -1 && row[medioIdx] ? String(row[medioIdx]).trim() : 'Transferencia';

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
