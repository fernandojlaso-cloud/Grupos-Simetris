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

  // Iterate over all sheets in the workbook
  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    // Convert to 2D array of strings/numbers
    const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false });
    if (!rawRows || rawRows.length < 1) continue;

    const normSheetName = normalizeText(sheetName);
    const sheetIsIncome = normSheetName.includes('ingreso') || normSheetName.includes('origen') || normSheetName.includes('aporte') || normSheetName.includes('venta');

    // Score header rows to find the true table header row
    let bestHeaderIndex = -1;
    let highestScore = 0;

    for (let i = 0; i < Math.min(rawRows.length, 25); i++) {
      const row = rawRows[i];
      if (!Array.isArray(row) || row.length === 0) continue;
      
      let score = 0;
      const rowWords = row.map(c => normalizeText(c));

      for (const w of rowWords) {
        if (!w) continue;
        if (['fecha', 'date', 'fec', 'dia'].includes(w)) score += 5;
        if (['concepto', 'detalle', 'descripcion', 'movimiento', 'motivo'].includes(w)) score += 5;
        if (w.includes('monto $') || w.includes('importe $') || w.includes('pesos') || w.includes('monto ($)') || w.includes('total $') || w.includes('monto pesos') || w === '$' || w === 'ars') score += 5;
        if (w.includes('u$s') || w.includes('usd') || w.includes('dolar') || w.includes('dolares') || w.includes('monto u$s') || w.includes('monto usd') || w === 'u$d' || w === 'us$') score += 5;
        if (w.includes('t.c.') || w.includes('t.c') || w === 'tc' || w.includes('tipo de cambio') || w.includes('t/c') || w.includes('cotiz') || w.includes('cambio')) score += 4;
        if (w.includes('rubro') || w.includes('cuenta') || w.includes('categoria') || w.includes('subrubro')) score += 3;
        if (w.includes('proveedor') || w.includes('cliente') || w.includes('destinatario') || w.includes('pagado a') || w.includes('aportante')) score += 3;
        if (w.includes('medio') || w.includes('forma de pago') || w.includes('pago')) score += 2;
      }

      if (score > highestScore) {
        highestScore = score;
        bestHeaderIndex = i;
      }
    }

    // If no good header row was found (score < 4), default to 0
    let headerIndex = highestScore >= 4 ? bestHeaderIndex : 0;
    const headerRow = rawRows[headerIndex] || [];
    const headers = Array.isArray(headerRow) ? headerRow.map((h: any) => normalizeText(h)) : [];

    // Safe column finder function
    const getExactOrIncludesColIdx = (exactMatches: string[], partialKeywords: string[]) => {
      const normExact = exactMatches.map(k => normalizeText(k));
      const normPartial = partialKeywords.map(k => normalizeText(k));

      // 1. Try exact match first
      const exactIdx = headers.findIndex(h => h && normExact.includes(h));
      if (exactIdx !== -1) return exactIdx;

      // 2. Try partial match
      return headers.findIndex(h => {
        if (!h) return false;
        return normPartial.some(k => h.includes(k));
      });
    };

    const fechaIdx = getExactOrIncludesColIdx(
      ['fecha', 'date', 'fec', 'dia'],
      ['fecha', 'date']
    );

    const tipoIdx = getExactOrIncludesColIdx(
      ['tipo', 'origen', 'aplicacion', 'movimiento'],
      ['tipo de mov', 'tipo mov']
    );

    const rubroIdx = getExactOrIncludesColIdx(
      ['rubro', 'cuenta', 'categoria', 'subrubro', 'item'],
      ['rubro', 'cuenta', 'categoria']
    );

    const conceptoIdx = getExactOrIncludesColIdx(
      ['concepto', 'detalle', 'descripcion', 'proveedor / detalle', 'movimiento', 'observacion', 'gasto', 'motivo'],
      ['concepto', 'detalle', 'descripcion', 'observacion']
    );

    // Monto ARS (Avoid matching 'u$s' which contains '$')
    let montoARSIdx = headers.findIndex(h => {
      if (!h) return false;
      if (h.includes('u$s') || h.includes('usd') || h.includes('us$') || h.includes('dolar')) return false;
      if (h.includes('tc') || h.includes('t.c') || h.includes('tipo de cambio') || h.includes('cotiz')) return false;
      return (
        h === '$' ||
        h === 'pesos' ||
        h === 'monto' ||
        h === 'importe' ||
        h.includes('monto $') ||
        h.includes('importe $') ||
        h.includes('pesos') ||
        h.includes('monto ($)') ||
        h.includes('importe ($)') ||
        h.includes('total $') ||
        h.includes('monto pesos') ||
        h.includes('ars')
      );
    });

    // Monto USD
    let montoUSDIdx = headers.findIndex(h => {
      if (!h) return false;
      if (h.includes('tc') || h.includes('t.c') || h.includes('tipo de cambio') || h.includes('cotiz')) return false;
      return (
        h === 'u$s' ||
        h === 'usd' ||
        h === 'us$' ||
        h === 'u$d' ||
        h === 'dolar' ||
        h === 'dolares' ||
        h.includes('u$s') ||
        h.includes('usd') ||
        h.includes('monto u$s') ||
        h.includes('monto usd') ||
        h.includes('importe u$s') ||
        h.includes('total u$s') ||
        h.includes('dolares')
      );
    });

    // Tipo de Cambio
    const tcIdx = getExactOrIncludesColIdx(
      ['t.c.', 't.c', 'tc', 'tipo de cambio', 't/c', 'cotizacion', 'cotiz', 'cambio'],
      ['t.c', 'tc', 'tipo de cambio', 'cotiz', 'cambio']
    );

    const provIdx = getExactOrIncludesColIdx(
      ['proveedor', 'cliente', 'destinatario', 'pagado a', 'aportante', 'beneficiario'],
      ['proveedor', 'destinatario', 'cliente', 'pagado']
    );

    const medioIdx = getExactOrIncludesColIdx(
      ['medio', 'forma de pago', 'pago', 'cuenta bancaria', 'canal'],
      ['medio', 'forma de pago', 'cuenta']
    );

    const startRow = highestScore >= 4 ? headerIndex + 1 : 0;

    for (let i = startRow; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || !Array.isArray(row) || row.length === 0) continue;

      const errors: string[] = [];

      // Extract concept/detail
      let conceptRaw = '';
      if (conceptoIdx !== -1 && row[conceptoIdx] !== undefined) {
        conceptRaw = row[conceptoIdx];
      } else if (rubroIdx !== -1 && row[rubroIdx] !== undefined) {
        conceptRaw = row[rubroIdx];
      } else if (row[1] !== undefined && String(row[1]).trim() !== '') {
        conceptRaw = row[1];
      } else if (row[0] !== undefined) {
        conceptRaw = row[0];
      }

      const concept = String(conceptRaw || '').trim();
      if (!concept) continue; // Skip completely empty lines

      // Ignore summary / total rows
      const normConcept = normalizeText(concept);
      if (
        normConcept === 'total' || 
        normConcept === 'totales' || 
        normConcept === 'subtotal' || 
        normConcept === 'saldo' || 
        normConcept.startsWith('total ') ||
        normConcept.startsWith('resumen')
      ) {
        continue;
      }

      // Ignore rows that are actually header copies
      if (normConcept === 'concepto' || normConcept === 'detalle' || normConcept === 'fecha' || normConcept === 'fecha concepto') {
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
        normConcept.includes('vta u$s') ||
        normConcept.includes('venta divisas') ||
        normConcept.includes('cobro') ||
        normConcept.includes('canje')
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
          // Specific contractor / cost center matching
          if (lowerC.includes('walter') || (lowerC.includes('motor') && lowerC.includes('filtro'))) {
            categoryName = 'M.O. y Mat. - Motor y Filtro (Walter)';
          } else if (lowerC.includes('lazaro') && lowerC.includes('demolicion')) {
            categoryName = 'M.O. Demolición (Lázaro)';
          } else if (lowerC.includes('lazaro') || (lowerC.includes('albanil') && !lowerC.includes('miguel'))) {
            categoryName = 'M.O. Albañilería (Lázaro)';
          } else if (lowerC.includes('miguel') || lowerC.includes('plameria') || lowerC.includes('plomeria') || lowerC.includes('plomero')) {
            categoryName = 'M.O. Plomería Completa (Miguel)';
          } else if (lowerC.includes('marcelo') || lowerC.includes('meneghello') || lowerC.includes('electric')) {
            categoryName = 'M.O. Electricista (Marcelo Meneghello)';
          } else if (lowerC.includes('carlitos') || lowerC.includes('pintura') || lowerC.includes('techado')) {
            categoryName = 'M.O. Pintura y Techados (Carlitos)';
          } else if (lowerC.includes('m.o') || lowerC.includes('mano de obra')) {
            categoryName = 'Mano de Obra (M.O.)';
          } else if (lowerC.includes('acopio') || lowerC.includes('material') || lowerC.includes('ceramica') || lowerC.includes('abertura') || lowerC.includes('caldera') || lowerC.includes('canilla') || lowerC.includes('cemento') || lowerC.includes('hierro') || lowerC.includes('corralon')) {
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

      // Auto-detect contractor/payer if not present in column
      let detectedPayer = provIdx !== -1 && row[provIdx] !== undefined ? String(row[provIdx]).trim() : '';
      if (!detectedPayer) {
        const lowerC = normConcept;
        if (lowerC.includes('walter')) detectedPayer = 'Walter';
        else if (lowerC.includes('lazaro')) detectedPayer = 'Lázaro';
        else if (lowerC.includes('miguel')) detectedPayer = 'Miguel';
        else if (lowerC.includes('marcelo meneghello') || lowerC.includes('meneghello')) detectedPayer = 'Marcelo Meneghello';
        else if (lowerC.includes('carlitos')) detectedPayer = 'Carlitos';
        else if (lowerC.includes('mily') || lowerC.includes('fer')) detectedPayer = 'Mily y Fer';
      }

      // Parse amounts & exchange rate directly from detected columns
      let amountARS = montoARSIdx !== -1 && row[montoARSIdx] !== undefined ? parseArgentineNumber(row[montoARSIdx]) : 0;
      let exchangeRate = tcIdx !== -1 && row[tcIdx] !== undefined ? parseArgentineNumber(row[tcIdx]) : 0;
      let amountUSD = montoUSDIdx !== -1 && row[montoUSDIdx] !== undefined ? parseArgentineNumber(row[montoUSDIdx]) : 0;

      // 1. SMART FALLBACK: Extract from Concept Text (e.g. "Aporte Mily y Fer (vta. u$s 7.500 tac 200)")
      if (amountUSD === 0 || exchangeRate <= 1 || amountARS === 0) {
        // Look for USD amounts in text: "vta. u$s 7.500", "u$s 1.000", "USD 4400"
        const usdMatch = concept.match(/(?:vta\.?\s*|canje\s*)?u\$?s?\s*([0-9\.\,]+)/i) || concept.match(/usd\s*([0-9\.\,]+)/i);
        if (usdMatch && usdMatch[1]) {
          const parsedUSD = parseArgentineNumber(usdMatch[1]);
          if (parsedUSD > 0 && amountUSD === 0) {
            amountUSD = parsedUSD;
          }
        }

        // Look for TC in text: "tac 200", "t.c. 195,50", "tc 180", "t/c 210", "cotiz 175"
        const tcMatch = concept.match(/(?:tac|t\.c\.|tc|t\/c|cambio|cotiz(?:acion)?)\s*[:=]?\s*([0-9\.\,]+)/i);
        if (tcMatch && tcMatch[1]) {
          const parsedTC = parseArgentineNumber(tcMatch[1]);
          if (parsedTC > 0 && (exchangeRate <= 1 || exchangeRate === 0)) {
            exchangeRate = parsedTC;
          }
        }
      }

      // 2. SMART FALLBACK: Scan adjacent numeric columns in the row if amounts are still 0
      if (amountARS === 0 && amountUSD === 0) {
        const numericValues: number[] = [];
        row.forEach((cellVal, colIdx) => {
          if (colIdx === fechaIdx) return;
          const parsed = parseArgentineNumber(cellVal);
          if (parsed > 0) {
            numericValues.push(parsed);
          }
        });

        // If row has numbers, categorize them intelligently
        if (numericValues.length === 1) {
          // Single number: determine if ARS or USD based on scale or type
          if (numericValues[0] >= 10000 || type === 'egreso') {
            amountARS = numericValues[0];
          } else {
            amountUSD = numericValues[0];
          }
        } else if (numericValues.length >= 2) {
          // Identify TC (usually between 50 and 2500)
          const potentialTC = numericValues.find(n => n >= 50 && n <= 3000);
          if (potentialTC && (exchangeRate <= 1 || exchangeRate === 0)) {
            exchangeRate = potentialTC;
          }

          const otherNums = numericValues.filter(n => n !== exchangeRate);
          if (otherNums.length > 0) {
            const maxNum = Math.max(...otherNums);
            const minNum = Math.min(...otherNums);
            if (maxNum > minNum && minNum > 0) {
              amountARS = maxNum;
              amountUSD = minNum;
            } else {
              amountARS = maxNum;
            }
          }
        }
      }

      // 3. Mathematical Recalculation & Balancing
      if (exchangeRate <= 0) {
        exchangeRate = 1;
      }

      if (amountARS > 0 && exchangeRate > 1 && amountUSD === 0) {
        amountUSD = Math.round((amountARS / exchangeRate) * 100) / 100;
      } else if (amountUSD > 0 && exchangeRate > 1 && amountARS === 0) {
        amountARS = Math.round(amountUSD * exchangeRate * 100) / 100;
      } else if (amountARS > 0 && amountUSD > 0 && exchangeRate <= 1) {
        exchangeRate = Math.round((amountARS / amountUSD) * 100) / 100;
      } else if (amountARS > 0 && amountUSD === 0 && exchangeRate === 1) {
        amountUSD = amountARS; // fallback 1:1 if no TC
      } else if (amountUSD > 0 && amountARS === 0 && exchangeRate === 1) {
        amountARS = amountUSD;
      }

      // Final validity check
      if (amountARS <= 0 && amountUSD <= 0) {
        errors.push('El monto no pudo detectarse automáticamente');
      }

      const payerOrRecipient = (provIdx !== -1 && row[provIdx] !== undefined && String(row[provIdx]).trim()) ? String(row[provIdx]).trim() : detectedPayer;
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
