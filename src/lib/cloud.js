import { collection, doc, getDoc, getDocs, onSnapshot, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { normalizeData } from "./vault";

const CLIENTS = "clients";
const TRANSACTIONS = "transactions";
const BRAND_DOC = ["meta", "brand"];

function historyToData(history) {
  return (history || []).map((item) => ({
    id: item.id,
    kind: item.kind,
    date: item.date,
    note: item.note || "",
    createdAt: item.createdAt || "",
    endDate: item.endDate || "",
    fromEnd: item.fromEnd || "",
    months: item.months ?? null,
    daysLeft: item.daysLeft ?? null,
  }));
}

function clientToData(client) {
  return {
    group: client.group,
    name: client.name,
    packageName: client.packageName,
    phone: client.phone || "",
    note: client.note || "",
    status: client.status,
    startDate: client.group === "online" ? client.startDate || "" : "",
    endDate: client.group === "online" ? client.endDate || "" : "",
    totalLessons: client.group === "private" ? client.totalLessons : null,
    remainingLessons: client.group === "private" ? client.remainingLessons : null,
    history: historyToData(client.history),
    frozenAt: client.group === "online" && client.status === "frozen" ? client.frozenAt || "" : "",
    frozenDaysLeft: client.group === "online" && client.status === "frozen" ? client.frozenDaysLeft : null,
    createdAt: client.createdAt || new Date().toISOString(),
  };
}

function rowToClient(id, data) {
  return { id, ...data };
}

function transactionToData(entry) {
  return {
    type: entry.type,
    amount: entry.amount,
    date: entry.date,
    category: entry.category || "",
    note: entry.note || "",
    clientId: entry.clientId || "",
    createdAt: entry.createdAt || new Date().toISOString(),
  };
}

function rowToTransaction(id, data) {
  return { id, ...data };
}

function clientSignature(client) {
  const shared = {
    name: client.name,
    packageName: client.packageName,
    phone: client.phone || "",
    note: client.note || "",
    status: client.status,
    history: client.history || [],
  };
  if (client.group === "online") {
    return JSON.stringify({
      ...shared,
      startDate: client.startDate || "",
      endDate: client.endDate || "",
      frozenAt: client.frozenAt || "",
      frozenDaysLeft: client.frozenDaysLeft ?? null,
    });
  }
  return JSON.stringify({
    ...shared,
    totalLessons: client.totalLessons,
    remainingLessons: client.remainingLessons,
  });
}

function transactionSignature(entry) {
  return JSON.stringify({
    type: entry.type,
    amount: Number(entry.amount),
    date: entry.date,
    category: entry.category || "",
    note: entry.note || "",
    clientId: entry.clientId || "",
  });
}

async function commitOps(ops) {
  const size = 400;
  for (let index = 0; index < ops.length; index += size) {
    const batch = writeBatch(db);
    for (const apply of ops.slice(index, index + size)) apply(batch);
    await batch.commit();
  }
}

export function subscribeWorkspace(onData, onError) {
  let clients = [];
  let transactions = [];
  let brandName = "Koçluk Paneli";
  let clientsReady = false;
  let transactionsReady = false;
  let brandReady = false;

  function emit() {
    if (!clientsReady || !transactionsReady || !brandReady) return;
    onData(normalizeData({ brandName, clients, transactions }));
  }

  const unsubClients = onSnapshot(
    collection(db, CLIENTS),
    (snap) => {
      clients = snap.docs.map((item) => rowToClient(item.id, item.data()));
      clientsReady = true;
      emit();
    },
    onError,
  );
  const unsubTransactions = onSnapshot(
    collection(db, TRANSACTIONS),
    (snap) => {
      transactions = snap.docs.map((item) => rowToTransaction(item.id, item.data()));
      transactionsReady = true;
      emit();
    },
    onError,
  );
  const unsubBrand = onSnapshot(
    doc(db, ...BRAND_DOC),
    (snap) => {
      brandName = snap.exists() ? snap.data().brandName : "Koçluk Paneli";
      brandReady = true;
      emit();
    },
    onError,
  );

  return () => {
    unsubClients();
    unsubTransactions();
    unsubBrand();
  };
}

export async function loadWorkspace() {
  const [brandSnap, clientSnap, transactionSnap] = await Promise.all([
    getDoc(doc(db, ...BRAND_DOC)),
    getDocs(collection(db, CLIENTS)),
    getDocs(collection(db, TRANSACTIONS)),
  ]);
  return normalizeData({
    brandName: brandSnap.exists() ? brandSnap.data().brandName : "Koçluk Paneli",
    clients: clientSnap.docs.map((item) => rowToClient(item.id, item.data())),
    transactions: transactionSnap.docs.map((item) => rowToTransaction(item.id, item.data())),
  });
}

export async function saveDiff(previous, next) {
  const ops = [];
  if (previous.brandName !== next.brandName) {
    ops.push((batch) => batch.set(doc(db, ...BRAND_DOC), { brandName: next.brandName }));
  }

  const previousClients = new Map(previous.clients.map((client) => [client.id, client]));
  const nextClients = new Map(next.clients.map((client) => [client.id, client]));
  for (const [id, client] of nextClients) {
    const before = previousClients.get(id);
    if (!before || clientSignature(before) !== clientSignature(client)) {
      ops.push((batch) => batch.set(doc(db, CLIENTS, id), clientToData(client)));
    }
  }
  for (const id of previousClients.keys()) {
    if (!nextClients.has(id)) ops.push((batch) => batch.delete(doc(db, CLIENTS, id)));
  }

  const previousEntries = new Map(previous.transactions.map((entry) => [entry.id, entry]));
  const nextEntries = new Map(next.transactions.map((entry) => [entry.id, entry]));
  for (const [id, entry] of nextEntries) {
    const before = previousEntries.get(id);
    if (!before || transactionSignature(before) !== transactionSignature(entry)) {
      ops.push((batch) => batch.set(doc(db, TRANSACTIONS, id), transactionToData(entry)));
    }
  }
  for (const id of previousEntries.keys()) {
    if (!nextEntries.has(id)) ops.push((batch) => batch.delete(doc(db, TRANSACTIONS, id)));
  }

  if (ops.length) await commitOps(ops);
}

export async function mergeLocalData(localData) {
  const current = await loadWorkspace();
  const incoming = normalizeData(localData);
  const clients = new Map(current.clients.map((client) => [client.id, client]));
  for (const client of incoming.clients) clients.set(client.id, client);
  const transactions = new Map(current.transactions.map((entry) => [entry.id, entry]));
  for (const entry of incoming.transactions) transactions.set(entry.id, entry);
  const merged = normalizeData({
    brandName: incoming.brandName || current.brandName,
    clients: [...clients.values()],
    transactions: [...transactions.values()],
  });
  await saveDiff(current, merged);
  return {
    clients: incoming.clients.length,
    transactions: incoming.transactions.length,
  };
}
