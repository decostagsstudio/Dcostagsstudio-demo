/* =========================================================
   DeCosta GS — lectura y escritura de hojas de cálculo
   Sin dependencias: lee .xlsx (Excel, Numbers, Google Sheets,
   LibreOffice) y CSV con coma, punto y coma o tabulador, y
   genera .xlsx que Excel abre directamente.
   ========================================================= */
(function (root) {
  "use strict";

  /* ---------- XML helpers ---------- */

  const XML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

  function decodeXml(text) {
    return String(text || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
      if (code[0] === "#") {
        const num = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(num) ? String.fromCodePoint(num) : match;
      }
      return XML_ENTITIES[code.toLowerCase()] ?? match;
    });
  }

  function encodeXml(text) {
    return String(text ?? "")
      // Characters not allowed in XML 1.0
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function attr(tag, name) {
    const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`).exec(tag);
    return match ? decodeXml(match[2] ?? match[3]) : null;
  }

  // Text of every <t> inside a fragment, skipping phonetic runs (<rPh>).
  function textRuns(fragment) {
    const clean = fragment.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "");
    let out = "";
    const re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g;
    let m;
    while ((m = re.exec(clean))) out += decodeXml(m[1] || "");
    return out;
  }

  /* ---------- ZIP reading ---------- */

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Este navegador no puede leer archivos Excel. Actualízalo o usa CSV.");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZip(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error("El archivo no es un Excel válido (.xlsx).");

    const count = view.getUint16(eocd + 10, true);
    let ptr = view.getUint32(eocd + 16, true);
    const decoder = new TextDecoder();
    const entries = new Map();

    for (let i = 0; i < count; i += 1) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const method = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOffset = view.getUint32(ptr + 42, true);
      const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.set(name.replace(/^\/+/, ""), { method, compSize, localOffset });
      ptr += 46 + nameLen + extraLen + commentLen;
    }

    return {
      has: (name) => entries.has(name),
      async text(name) {
        const entry = entries.get(name);
        if (!entry) return null;
        const local = entry.localOffset;
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = bytes.subarray(start, start + entry.compSize);
        let raw;
        if (entry.method === 0) raw = data;
        else if (entry.method === 8) raw = await inflateRaw(data);
        else throw new Error("Formato de compresión no compatible en el Excel.");
        return decoder.decode(raw);
      },
    };
  }

  /* ---------- XLSX reading ---------- */

  function columnIndex(ref) {
    const letters = /^([A-Z]+)/i.exec(ref || "");
    if (!letters) return -1;
    let n = 0;
    for (const ch of letters[1].toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function resolveTarget(target) {
    if (!target) return "";
    if (target.startsWith("/")) return target.slice(1);
    const parts = `xl/${target}`.split("/");
    const out = [];
    parts.forEach((part) => {
      if (part === "..") out.pop();
      else if (part && part !== ".") out.push(part);
    });
    return out.join("/");
  }

  /**
   * Reads an .xlsx file and returns { sheetName, rows }, where rows is an
   * array of arrays of cell values (strings, numbers or booleans).
   * preferredSheets: names to look for first (case-insensitive).
   */
  async function readXlsx(buffer, preferredSheets = []) {
    const zip = await readZip(buffer);
    const workbook = await zip.text("xl/workbook.xml");
    if (!workbook) throw new Error("El archivo no es un Excel válido (.xlsx).");

    const rels = (await zip.text("xl/_rels/workbook.xml.rels")) || "";
    const relTargets = {};
    (rels.match(/<(?:\w+:)?Relationship\b[^>]*>/g) || []).forEach((tag) => {
      relTargets[attr(tag, "Id")] = attr(tag, "Target");
    });

    const sheets = (workbook.match(/<(?:\w+:)?sheet\b[^>]*>/g) || []).map((tag) => ({
      name: attr(tag, "name") || "",
      target: resolveTarget(relTargets[attr(tag, "r:id")] || ""),
    })).filter((s) => s.target && zip.has(s.target));
    if (!sheets.length) throw new Error("El Excel no tiene hojas con datos.");

    const wanted = preferredSheets.map((n) => n.toLowerCase());
    const sheet = sheets.find((s) => wanted.includes(s.name.toLowerCase())) || sheets[0];

    const sharedXml = (await zip.text("xl/sharedStrings.xml")) || "";
    const shared = (sharedXml.match(/<(?:\w+:)?si\b[\s\S]*?<\/(?:\w+:)?si>|<(?:\w+:)?si\s*\/>/g) || []).map(textRuns);

    const xml = await zip.text(sheet.target);
    const rows = [];
    const rowRe = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
    const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let rowMatch;
    let nextRow = 0;
    while ((rowMatch = rowRe.exec(xml))) {
      const rowNumber = Number(attr(`<row ${rowMatch[1]}>`, "r")) || nextRow + 1;
      nextRow = rowNumber;
      const cells = [];
      let cellMatch;
      let nextCol = 0;
      const body = rowMatch[2] || "";
      cellRe.lastIndex = 0;
      while ((cellMatch = cellRe.exec(body))) {
        const head = `<c ${cellMatch[1]}>`;
        const inner = cellMatch[2] || "";
        const ref = attr(head, "r");
        const col = ref ? columnIndex(ref) : nextCol;
        nextCol = col + 1;
        const type = attr(head, "t") || "n";
        const vMatch = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(inner);
        const raw = vMatch ? decodeXml(vMatch[1]) : "";
        let value = "";
        if (type === "s") value = shared[Number(raw)] ?? "";
        else if (type === "inlineStr") value = textRuns(inner);
        else if (type === "str") value = raw;
        else if (type === "b") value = raw === "1";
        else if (type === "e") value = "";
        else value = raw === "" ? "" : Number(raw);
        cells[col] = value;
      }
      for (let i = 0; i < cells.length; i += 1) if (cells[i] === undefined) cells[i] = "";
      rows[rowNumber - 1] = cells;
    }
    for (let i = 0; i < rows.length; i += 1) if (!rows[i]) rows[i] = [];
    return { sheetName: sheet.name, rows };
  }

  /* ---------- CSV reading ---------- */

  function decodeText(buffer) {
    const bytes = new Uint8Array(buffer);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
    } catch {
      // Excel en Windows guarda "CSV (delimitado por comas)" en Windows-1252.
      return new TextDecoder("windows-1252").decode(bytes);
    }
  }

  function detectDelimiter(text) {
    const counts = { ";": 0, ",": 0, "\t": 0 };
    let inQuotes = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && (ch === "\n" || ch === "\r")) break;
      else if (!inQuotes && ch in counts) counts[ch] += 1;
    }
    const [best, hits] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return hits > 0 ? best : ",";
  }

  function parseCsv(text) {
    const source = String(text || "").replace(/^﻿/, "");
    const delimiter = detectDelimiter(source);
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    for (let i = 0; i < source.length; i += 1) {
      const ch = source[i];
      if (inQuotes) {
        if (ch === '"' && source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && source[i + 1] === "\n") i += 1;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
    if (field !== "" || row.length) {
      row.push(field);
      rows.push(row);
    }
    return { delimiter, rows };
  }

  /**
   * Reads a File (xlsx or csv). Returns { kind, sheetName, rows }.
   */
  async function readSpreadsheetFile(file, preferredSheets = []) {
    const name = String(file?.name || "").toLowerCase();
    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 4));
    const isZip = head[0] === 0x50 && head[1] === 0x4b;
    const isOldExcel = head[0] === 0xd0 && head[1] === 0xcf;

    if (isOldExcel || name.endsWith(".xls")) {
      throw new Error("Es un Excel antiguo (.xls). Ábrelo en Excel y usa «Guardar como» → Libro de Excel (.xlsx).");
    }
    if (isZip) {
      const result = await readXlsx(buffer, preferredSheets);
      return { kind: "xlsx", ...result };
    }
    if (name.endsWith(".numbers") || name.endsWith(".ods")) {
      throw new Error("Exporta el archivo como Excel (.xlsx) antes de importarlo.");
    }
    const { rows } = parseCsv(decodeText(buffer));
    return { kind: "csv", sheetName: "", rows };
  }

  /* ---------- ZIP + XLSX writing ---------- */

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [];
    const central = [];
    let offset = 0;

    files.forEach(({ name, content }) => {
      const nameBytes = encoder.encode(name);
      const data = typeof content === "string" ? encoder.encode(content) : content;
      const crc = crc32(data);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);
      local.setUint16(8, 0, true);
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);

      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true);
      entry.setUint16(6, 20, true);
      entry.setUint16(8, 0x0800, true);
      entry.setUint16(10, 0, true);
      entry.setUint16(12, dosTime, true);
      entry.setUint16(14, dosDate, true);
      entry.setUint32(16, crc, true);
      entry.setUint32(20, data.length, true);
      entry.setUint32(24, data.length, true);
      entry.setUint16(28, nameBytes.length, true);
      entry.setUint32(42, offset, true);
      central.push(new Uint8Array(entry.buffer), nameBytes);

      offset += 30 + nameBytes.length + data.length;
    });

    const centralSize = central.reduce((sum, part) => sum + part.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);

    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }

  function columnName(index) {
    let n = index + 1;
    let name = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  // Style ids: 0 normal, 1 header (bold, grey fill, bottom border), 2 wrapped text, 3 price (0,00)
  const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  function sheetXml(sheet) {
    const widths = sheet.widths || [];
    const numberCols = new Set(sheet.numberColumns || []);
    const cols = widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";
    const freeze = sheet.freezeHeader
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
    const rowsXml = sheet.rows.map((row, r) => {
      const cells = row.map((value, c) => {
        const ref = `${columnName(c)}${r + 1}`;
        const isHeader = sheet.freezeHeader && r === 0;
        if (value === null || value === undefined || value === "") {
          return isHeader ? `<c r="${ref}" s="1"/>` : "";
        }
        if (typeof value === "number" && Number.isFinite(value)) {
          return `<c r="${ref}"${numberCols.has(c) ? ' s="3"' : ""}><v>${value}</v></c>`;
        }
        const style = isHeader ? ' s="1"' : sheet.wrap ? ' s="2"' : "";
        return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${encodeXml(value)}</t></is></c>`;
      }).join("");
      return `<row r="${r + 1}">${cells}</row>`;
    }).join("");
    const filter = sheet.autoFilter && sheet.rows.length
      ? `<autoFilter ref="A1:${columnName(Math.max(0, (sheet.rows[0] || []).length - 1))}${Math.max(1, sheet.rows.length)}"/>`
      : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${freeze}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowsXml}</sheetData>${filter}</worksheet>`;
  }

  /**
   * sheets: [{ name, rows: [[...]], widths?: [n], freezeHeader?, autoFilter?, wrap?, numberColumns?: [i] }]
   */
  function writeXlsx(sheets) {
    const safeName = (name, i) => String(name || `Hoja${i + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
    const files = [
      {
        name: "[Content_Types].xml",
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
      },
      {
        name: "_rels/.rels",
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      },
      {
        name: "xl/workbook.xml",
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${encodeXml(safeName(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
      },
      {
        name: "xl/_rels/workbook.xml.rels",
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      },
      { name: "xl/styles.xml", content: STYLES_XML },
      ...sheets.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXml(sheet) })),
    ];
    return buildZip(files);
  }

  root.DCOSTA_SHEET = { readSpreadsheetFile, readXlsx, parseCsv, decodeText, writeXlsx };
})(typeof window !== "undefined" ? window : globalThis);
