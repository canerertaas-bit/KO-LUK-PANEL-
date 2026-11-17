import { todayIso } from "./format";

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textCell(value) {
  return `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`;
}

function numberCell(value) {
  return `<Cell><Data ss:Type="Number">${Number(value) || 0}</Data></Cell>`;
}

function sheet(name, headers, rows) {
  const head = `<Row>${headers.map((header) => textCell(header)).join("")}</Row>`;
  const body = rows
    .map((row) => `<Row>${row.map((cell) => (cell.type === "number" ? numberCell(cell.value) : textCell(cell.value))).join("")}</Row>`)
    .join("");
  return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${head}${body}</Table></Worksheet>`;
}

function groupLabel(group) {
  return group === "online" ? "Online danışan" : "Özel ders";
}

export function downloadWorkbook(data) {
  const clients = sheet(
    "Danışanlar",
    ["Ad", "Grup", "Paket", "Telefon", "Not", "Durum", "Başlangıç", "Bitiş", "Toplam ders", "Kalan ders", "Kayıt zamanı"],
    data.clients.map((client) => [
      { value: client.name },
      { value: groupLabel(client.group) },
      { value: client.packageName },
      { value: client.phone },
      { value: client.note },
      { value: client.status === "active" ? "Aktif" : "Pasif" },
      { value: client.startDate || "" },
      { value: client.endDate || "" },
      client.group === "private" ? { type: "number", value: client.totalLessons } : { value: "" },
      client.group === "private" ? { type: "number", value: client.remainingLessons } : { value: "" },
      { value: client.createdAt },
    ]),
  );

  const names = new Map(data.clients.map((client) => [client.id, client.name]));
  const transactions = sheet(
    "Kasa",
    ["Tarih", "Tür", "Tutar", "Kategori", "Not", "Danışan", "Kayıt zamanı"],
    data.transactions.map((entry) => [
      { value: entry.date },
      { value: entry.type === "income" ? "Gelir" : "Gider" },
      { type: "number", value: entry.amount },
      { value: entry.category },
      { value: entry.note },
      { value: names.get(entry.clientId) || "" },
      { value: entry.createdAt },
    ]),
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${clients}
${transactions}
</Workbook>`;

  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `kocluk-panel-${todayIso()}.xls`;
  link.click();
  URL.revokeObjectURL(link.href);
}
