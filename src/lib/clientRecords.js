import { addCalendarMonths, addDays, daysLeft, todayIso } from "./format";

function entry(kind, fields) {
  return {
    id: crypto.randomUUID(),
    kind,
    date: fields.date || todayIso(),
    note: String(fields.note || "").trim(),
    createdAt: new Date().toISOString(),
    endDate: fields.endDate || "",
    fromEnd: fields.fromEnd || "",
    months: Number.isInteger(fields.months) ? fields.months : null,
    daysLeft: Number.isFinite(fields.daysLeft) ? fields.daysLeft : null,
  };
}

export function renewalBase(client) {
  const left = daysLeft(client.endDate);
  if (left !== null && left > 0) return client.endDate;
  return todayIso();
}

export function canRenew(client) {
  if (client.group !== "online" || client.status === "frozen") return false;
  if (client.status === "passive") return true;
  const left = daysLeft(client.endDate);
  return left !== null && left <= 7;
}

export function recordLesson(client, date, note) {
  if (client.group !== "private" || client.remainingLessons <= 0) return client;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return client;
  return {
    ...client,
    remainingLessons: client.remainingLessons - 1,
    history: [entry("lesson", { date, note }), ...(client.history || [])],
  };
}

export function removeLesson(client, entryId) {
  const current = (client.history || []).find((item) => item.id === entryId && item.kind === "lesson");
  if (!current || client.group !== "private") return client;
  return {
    ...client,
    remainingLessons: Math.min(client.totalLessons, client.remainingLessons + 1),
    history: client.history.filter((item) => item.id !== entryId),
  };
}

export function renewPackage(client, { endDate, months, note }) {
  if (client.group !== "online" || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return client;
  return {
    ...client,
    status: "active",
    endDate,
    frozenAt: "",
    frozenDaysLeft: null,
    history: [
      entry("renew", { date: todayIso(), note, endDate, fromEnd: client.endDate || "", months }),
      ...(client.history || []),
    ],
  };
}

export function freezePackage(client) {
  if (client.group !== "online" || client.status !== "active") return client;
  const left = daysLeft(client.endDate);
  if (left === null) return client;
  const days = Math.max(0, left);
  return {
    ...client,
    status: "frozen",
    frozenAt: todayIso(),
    frozenDaysLeft: days,
    history: [
      entry("freeze", { date: todayIso(), daysLeft: days, endDate: client.endDate || "" }),
      ...(client.history || []),
    ],
  };
}

export function resumePackage(client) {
  if (client.group !== "online" || client.status !== "frozen") return client;
  const days = Number.isFinite(client.frozenDaysLeft) ? Math.max(0, client.frozenDaysLeft) : 0;
  const endDate = addDays(todayIso(), days);
  return {
    ...client,
    status: "active",
    endDate,
    frozenAt: "",
    frozenDaysLeft: null,
    history: [
      entry("resume", { date: todayIso(), daysLeft: days, endDate, fromEnd: client.endDate || "" }),
      ...(client.history || []),
    ],
  };
}

export function suggestedRenewalEnd(client, months) {
  return addCalendarMonths(renewalBase(client), months);
}

export function scheduleText(client) {
  const lessons = (client.history || [])
    .filter((item) => item.kind === "lesson")
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const lines = [
    client.name,
    `Toplam ders: ${client.totalLessons}`,
    `Kalan ders: ${client.remainingLessons}`,
    "",
    "Yapılan dersler:",
  ];
  if (lessons.length === 0) lines.push("• Henüz ders yok");
  else {
    for (const lesson of lessons) {
      const [year, month, day] = lesson.date.split("-");
      const label = `${Number(day)}.${Number(month)}.${year}`;
      lines.push(lesson.note ? `• ${label} — ${lesson.note}` : `• ${label}`);
    }
  }
  return lines.join("\n");
}
