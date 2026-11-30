import { useEffect, useMemo, useState } from "react";
import {
  canRenew,
  freezePackage,
  recordLesson,
  removeLesson,
  renewalBase,
  renewPackage,
  resumePackage,
  scheduleText,
  suggestedRenewalEnd,
} from "../lib/clientRecords";
import { addCalendarMonths, daysLeft, fold, formatDate, formatShortDate, todayIso } from "../lib/format";
import { buttonDanger, buttonGhost, buttonPrimary, buttonSecondary, Field, inputClass, Modal } from "./ui";

const FILTERS = [
  { id: "all", label: "Tümü" },
  { id: "active", label: "Aktifler" },
  { id: "passive", label: "Pasifler" },
  { id: "frozen", label: "Dondurulanlar" },
];

const STATUS_RANK = { active: 0, frozen: 1, passive: 2 };

function wholeNumber(value) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) return NaN;
  return Number(text);
}

function blankClient(group) {
  return {
    id: "",
    group,
    name: "",
    packageName: "",
    phone: "",
    note: "",
    status: "active",
    startDate: todayIso(),
    endDate: "",
    totalLessons: "8",
    remainingLessons: "8",
    createdAt: "",
  };
}

function clientToForm(client) {
  return {
    ...blankClient(client.group),
    ...client,
    totalLessons: client.totalLessons ?? "",
    remainingLessons: client.remainingLessons ?? "",
  };
}

function onlineTone(client) {
  if (client.status !== "active") return "calm";
  const left = daysLeft(client.endDate);
  if (left === null) return "calm";
  if (left <= 0) return "bad";
  if (left <= 7) return "warn";
  return "calm";
}

function privateTone(client) {
  if (client.status !== "active") return "calm";
  if (client.remainingLessons <= 2) return client.remainingLessons === 0 ? "bad" : "warn";
  return "calm";
}

function toneClass(tone) {
  if (tone === "bad") return "border-bad/50 bg-bad/10";
  if (tone === "warn") return "border-warn/50 bg-warn/10";
  return "border-line bg-card";
}

export default function ClientsView({ clients, onCommit }) {
  const [group, setGroup] = useState("online");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [lessonFor, setLessonFor] = useState(null);
  const [renewFor, setRenewFor] = useState(null);
  const [detailId, setDetailId] = useState(null);

  const counts = useMemo(() => {
    const online = clients.filter((client) => client.group === "online" && client.status === "active");
    const lessons = clients.filter((client) => client.group === "private" && client.status === "active");
    return {
      online: online.length,
      lessons: lessons.length,
      expired: online.filter((client) => (daysLeft(client.endDate) ?? 1) <= 0).length,
      low: lessons.filter((client) => client.remainingLessons <= 2).length,
    };
  }, [clients]);

  const visible = useMemo(() => {
    const needle = fold(query.trim());
    return clients
      .filter((client) => client.group === group)
      .filter((client) => (filter === "all" ? true : client.status === filter))
      .filter((client) => {
        if (!needle) return true;
        return fold(`${client.name} ${client.packageName} ${client.phone} ${client.note}`).includes(needle);
      })
      .sort((a, b) => {
        const rank = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
        if (rank !== 0) return rank;
        if (group === "online") {
          const aLeft = a.status === "frozen" ? a.frozenDaysLeft ?? 9999 : daysLeft(a.endDate) ?? 9999;
          const bLeft = b.status === "frozen" ? b.frozenDaysLeft ?? 9999 : daysLeft(b.endDate) ?? 9999;
          return aLeft - bLeft;
        }
        return a.remainingLessons - b.remainingLessons || a.name.localeCompare(b.name, "tr");
      });
  }, [clients, filter, group, query]);

  function update(id, patch) {
    onCommit((data) => ({
      ...data,
      clients: data.clients.map((client) => (client.id === id ? { ...client, ...patch } : client)),
    }));
  }

  function replaceClient(nextClient) {
    onCommit((data) => ({
      ...data,
      clients: data.clients.map((client) => (client.id === nextClient.id ? nextClient : client)),
    }));
  }

  function saveForm(event) {
    event.preventDefault();
    const name = form.name.trim();
    const packageName = form.packageName.trim();
    if (!name || !packageName) {
      setFormError("Ad ve paket adı gerekli.");
      return;
    }
    let nextClient;
    if (form.group === "online") {
      if (!form.startDate || !form.endDate) {
        setFormError("Başlangıç ve bitiş tarihi gerekli.");
        return;
      }
      if (form.endDate < form.startDate) {
        setFormError("Bitiş tarihi başlangıçtan önce olamaz.");
        return;
      }
      nextClient = {
        id: form.id || crypto.randomUUID(),
        group: "online",
        name,
        packageName,
        phone: form.phone.trim(),
        note: form.note.trim(),
        status: form.status,
        startDate: form.startDate,
        endDate: form.endDate,
        createdAt: form.createdAt || new Date().toISOString(),
      };
    } else {
      const total = wholeNumber(form.totalLessons);
      const remaining = wholeNumber(form.remainingLessons);
      if (!Number.isInteger(total) || total < 1) {
        setFormError("Toplam ders 1 veya daha büyük bir tam sayı olmalı.");
        return;
      }
      if (!Number.isInteger(remaining) || remaining < 0 || remaining > total) {
        setFormError("Kalan ders, 0 ile toplam ders arasında olmalı.");
        return;
      }
      nextClient = {
        id: form.id || crypto.randomUUID(),
        group: "private",
        name,
        packageName,
        phone: form.phone.trim(),
        note: form.note.trim(),
        status: form.status,
        totalLessons: total,
        remainingLessons: remaining,
        createdAt: form.createdAt || new Date().toISOString(),
      };
    }
    onCommit((data) => {
      const previous = data.clients.find((client) => client.id === nextClient.id);
      if (!previous) return { ...data, clients: [{ ...nextClient, history: [] }, ...data.clients] };
      const keptFrozen = previous.status === "frozen";
      const merged = {
        ...previous,
        ...nextClient,
        status: keptFrozen ? "frozen" : nextClient.status,
        history: previous.history || [],
        frozenAt: keptFrozen ? previous.frozenAt || "" : "",
        frozenDaysLeft: keptFrozen ? previous.frozenDaysLeft : null,
      };
      return {
        ...data,
        clients: data.clients.map((client) => (client.id === merged.id ? merged : client)),
      };
    });
    setForm(null);
  }

  return (
    <section className="space-y-4">
      {counts.expired || counts.low ? (
        <div className="rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm leading-6 text-warn">
          {counts.expired ? `${counts.expired} online paketin süresi doldu. ` : ""}
          {counts.low ? `${counts.low} öğrencinin kalan dersi 2 veya altında.` : ""}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 rounded-3xl border border-line bg-panel p-1.5">
        <GroupButton
          active={group === "online"}
          label="Online Danışanlar"
          count={counts.online}
          onClick={() => setGroup("online")}
        />
        <GroupButton
          active={group === "private"}
          label="Özel Ders"
          count={counts.lessons}
          onClick={() => setGroup("private")}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          className={inputClass}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="İsim, paket veya telefon ara"
          aria-label="Danışan ara"
        />
        <button
          type="button"
          className={`${buttonPrimary} shrink-0`}
          onClick={() => {
            setFormError("");
            setForm(blankClient(group));
          }}
        >
          Yeni kayıt
        </button>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="Durum filtresi">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={filter === item.id}
            className={filter === item.id ? buttonPrimary : buttonSecondary}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line px-5 py-12 text-center">
          <p className="font-display text-2xl">Bu listede kimse yok</p>
          <p className="mt-2 text-sm text-mist">Yeni kayıt ekleyebilir veya filtreyi değiştirebilirsin.</p>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((client) =>
            client.group === "online" ? (
              <OnlineCard
                key={client.id}
                client={client}
                onEdit={() => {
                  setFormError("");
                  setForm(clientToForm(client));
                }}
                onToggle={() =>
                  update(client.id, {
                    status: client.status === "active" ? "passive" : "active",
                    frozenAt: "",
                    frozenDaysLeft: null,
                  })
                }
                onRenew={() => setRenewFor(client)}
                onFreeze={() => replaceClient(freezePackage(client))}
                onResume={() => replaceClient(resumePackage(client))}
                onDetail={() => setDetailId(client.id)}
                onDelete={() => setPendingDelete(client)}
              />
            ) : (
              <PrivateCard
                key={client.id}
                client={client}
                onEdit={() => {
                  setFormError("");
                  setForm(clientToForm(client));
                }}
                onToggle={() =>
                  update(client.id, { status: client.status === "active" ? "passive" : "active" })
                }
                onLesson={() => setLessonFor(client)}
                onShift={() =>
                  update(client.id, {
                    remainingLessons: Math.min(client.totalLessons, client.remainingLessons + 1),
                  })
                }
                onDetail={() => setDetailId(client.id)}
                onDelete={() => setPendingDelete(client)}
              />
            ),
          )}
        </div>
      )}

      {form ? (
        <Modal
          title={form.id ? "Kaydı düzenle" : form.group === "online" ? "Online danışan" : "Özel ders öğrencisi"}
          onClose={() => setForm(null)}
        >
          <form className="space-y-4" onSubmit={saveForm}>
            <Field label="Ad soyad">
              <input
                className={inputClass}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
              />
            </Field>
            <Field label="Paket">
              <input
                className={inputClass}
                value={form.packageName}
                onChange={(event) => setForm({ ...form, packageName: event.target.value })}
                placeholder={form.group === "online" ? "8 haftalık online" : "10 derslik paket"}
                required
              />
            </Field>
            {form.group === "online" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Başlangıç">
                  <input
                    className={inputClass}
                    type="date"
                    value={form.startDate}
                    onChange={(event) => setForm({ ...form, startDate: event.target.value })}
                    required
                  />
                </Field>
                <Field label="Bitiş">
                  <input
                    className={inputClass}
                    type="date"
                    value={form.endDate}
                    onChange={(event) => setForm({ ...form, endDate: event.target.value })}
                    required
                  />
                </Field>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Toplam ders">
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={form.totalLessons}
                    onChange={(event) => setForm({ ...form, totalLessons: event.target.value })}
                    required
                  />
                </Field>
                <Field label="Kalan ders">
                  <input
                    className={inputClass}
                    inputMode="numeric"
                    value={form.remainingLessons}
                    onChange={(event) => setForm({ ...form, remainingLessons: event.target.value })}
                    required
                  />
                </Field>
              </div>
            )}
            <Field label="Telefon">
              <input
                className={inputClass}
                inputMode="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </Field>
            <Field label="Not">
              <textarea
                className={`${inputClass} min-h-24 resize-y`}
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
              />
            </Field>
            {form.status === "frozen" ? (
              <p className="text-sm leading-6 text-mist">
                Bu paket dondurulmuş. Süreyi devam ettirmek için karttaki düğmeyi kullan. Ad, paket ve not burada
                değişir; dondurulan gün sayısı durur.
              </p>
            ) : (
              <Field label="Durum">
                <select
                  className={inputClass}
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                >
                  <option value="active">Aktif</option>
                  <option value="passive">Pasif</option>
                </select>
              </Field>
            )}
            {formError ? <p className="text-sm text-bad">{formError}</p> : null}
            <div className="flex gap-2">
              <button type="button" className={`${buttonSecondary} flex-1`} onClick={() => setForm(null)}>
                Vazgeç
              </button>
              <button type="submit" className={`${buttonPrimary} flex-1`}>
                Kaydet
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {lessonFor ? (
        <LessonDialog
          client={lessonFor}
          onClose={() => setLessonFor(null)}
          onSave={(date, note) => {
            replaceClient(recordLesson(lessonFor, date, note));
            setLessonFor(null);
          }}
        />
      ) : null}

      {renewFor ? (
        <RenewDialog
          client={renewFor}
          onClose={() => setRenewFor(null)}
          onSave={(choice) => {
            replaceClient(renewPackage(renewFor, choice));
            setRenewFor(null);
          }}
        />
      ) : null}

      {detailId ? (
        <ClientDetail
          client={clients.find((client) => client.id === detailId)}
          onClose={() => setDetailId(null)}
          onRemoveLesson={(entryId) => {
            const current = clients.find((client) => client.id === detailId);
            if (current) replaceClient(removeLesson(current, entryId));
          }}
        />
      ) : null}

      {pendingDelete ? (
        <Modal title="Kaydı sil" onClose={() => setPendingDelete(null)}>
          <p className="text-sm leading-6 text-mist">
            {pendingDelete.name} kalıcı olarak silinecek. Pasife almak yerine silmek istediğinden emin misin?
          </p>
          <div className="mt-6 flex gap-2">
            <button type="button" className={`${buttonSecondary} flex-1`} onClick={() => setPendingDelete(null)}>
              Vazgeç
            </button>
            <button
              type="button"
              className={`${buttonDanger} flex-1`}
              onClick={() => {
                onCommit((data) => ({
                  ...data,
                  clients: data.clients.filter((client) => client.id !== pendingDelete.id),
                }));
                setPendingDelete(null);
              }}
            >
              Sil
            </button>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}

function GroupButton({ active, label, count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl px-3 py-3 text-left transition ${
        active ? "bg-gold text-ink" : "text-mist hover:bg-white/5"
      }`}
    >
      <span className="block text-sm font-semibold leading-5">{label}</span>
      <span className={`mt-1 block text-xs ${active ? "text-ink/70" : "text-mist/80"}`}>{count} aktif</span>
    </button>
  );
}

function StatusPill({ status }) {
  const label = status === "frozen" ? "Donduruldu" : status === "passive" ? "Pasif" : "Aktif";
  const tone =
    status === "active"
      ? "bg-good/15 text-good"
      : status === "frozen"
        ? "bg-gold/15 text-gold"
        : "bg-white/8 text-mist";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}

function OnlineCard({ client, onEdit, onToggle, onRenew, onFreeze, onResume, onDetail, onDelete }) {
  const left = client.status === "frozen" ? client.frozenDaysLeft : daysLeft(client.endDate);
  const tone = onlineTone(client);
  let detail = "Tarih eksik";
  if (client.status === "frozen") detail = `Donduruldu · ${left ?? 0} gün sabit`;
  else if (left !== null && left < 0) detail = `Süresi ${Math.abs(left)} gün önce doldu`;
  else if (left === 0) detail = "Paket bugün bitiyor";
  else if (left !== null) detail = `${left} gün kaldı`;

  return (
    <article className={`rounded-3xl border p-4 ${toneClass(tone)}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{client.name}</h3>
          <p className="text-sm text-mist">{client.packageName}</p>
        </div>
        <StatusPill status={client.status} />
      </div>
      <p className={`mt-4 text-sm font-medium ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-paper"}`}>
        {detail}
      </p>
      <p className="mt-1 text-xs text-mist">
        {formatShortDate(client.startDate)} — {formatShortDate(client.endDate)}
      </p>
      {client.phone ? (
        <a className="mt-3 block text-sm text-gold" href={`tel:${client.phone}`}>
          {client.phone}
        </a>
      ) : null}
      {client.note ? <p className="mt-2 text-sm leading-6 text-mist">{client.note}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {canRenew(client) ? (
          <button type="button" className={buttonPrimary} onClick={onRenew}>
            Paketi Yenile / Uzat
          </button>
        ) : null}
        {client.status === "active" ? (
          <button type="button" className={buttonSecondary} onClick={onFreeze} disabled={daysLeft(client.endDate) === null}>
            Paketi Dondur
          </button>
        ) : null}
        {client.status === "frozen" ? (
          <button type="button" className={buttonPrimary} onClick={onResume}>
            Paketi Aktifleştir / Devam Ettir
          </button>
        ) : (
          <button type="button" className={buttonSecondary} onClick={onToggle}>
            {client.status === "active" ? "Pasife al" : "Aktif yap"}
          </button>
        )}
        <button type="button" className={buttonGhost} onClick={onDetail}>
          Detay
        </button>
        <button type="button" className={buttonGhost} onClick={onEdit}>
          Düzenle
        </button>
        <button type="button" className={buttonGhost} onClick={onDelete}>
          Sil
        </button>
      </div>
    </article>
  );
}

function PrivateCard({ client, onEdit, onToggle, onLesson, onShift, onDetail, onDelete }) {
  const tone = privateTone(client);
  const ratio = client.totalLessons ? Math.min(100, (client.remainingLessons / client.totalLessons) * 100) : 0;
  const alert =
    client.remainingLessons === 0
      ? "Ders kalmadı"
      : client.remainingLessons <= 2
        ? "Kalan ders 2 veya altında"
        : `${client.remainingLessons} ders kaldı`;

  return (
    <article className={`rounded-3xl border p-4 ${toneClass(tone)}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{client.name}</h3>
          <p className="text-sm text-mist">{client.packageName}</p>
        </div>
        <StatusPill status={client.status} />
      </div>
      <p className={`mt-4 text-sm font-medium ${tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-paper"}`}>
        {alert}
      </p>
      <p className="mt-1 text-xs text-mist">
        {client.remainingLessons} / {client.totalLessons} ders
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink">
        <div className="h-full rounded-full bg-gold" style={{ width: `${ratio}%` }} />
      </div>
      {client.phone ? (
        <a className="mt-3 block text-sm text-gold" href={`tel:${client.phone}`}>
          {client.phone}
        </a>
      ) : null}
      {client.note ? <p className="mt-2 text-sm leading-6 text-mist">{client.note}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={buttonPrimary} disabled={client.remainingLessons <= 0} onClick={onLesson}>
          Ders Düş
        </button>
        <button
          type="button"
          className={buttonSecondary}
          disabled={client.remainingLessons >= client.totalLessons}
          onClick={() => onShift(1)}
        >
          +1
        </button>
        <button type="button" className={buttonSecondary} onClick={onToggle}>
          {client.status === "active" ? "Pasife al" : "Aktif yap"}
        </button>
        <button type="button" className={buttonGhost} onClick={onDetail}>
          Detay
        </button>
        <button type="button" className={buttonGhost} onClick={onEdit}>
          Düzenle
        </button>
        <button type="button" className={buttonGhost} onClick={onDelete}>
          Sil
        </button>
      </div>
    </article>
  );
}

function LessonDialog({ client, onClose, onSave }) {
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    if (!date) {
      setError("Ders tarihi gerekli.");
      return;
    }
    onSave(date, note);
  }

  return (
    <Modal title="Ders düş" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm leading-6 text-mist">
          {client.name} için bir ders kaydedilir ve kalan ders 1 azalır. Tarih varsayılan olarak bugündür.
        </p>
        <Field label="Ders tarihi">
          <input className={inputClass} type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </Field>
        <Field label="Kısa ders notu" hint="İsteğe bağlı.">
          <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex gap-2">
          <button type="button" className={`${buttonSecondary} flex-1`} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className={`${buttonPrimary} flex-1`}>
            Kaydet
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RenewDialog({ client, onClose, onSave }) {
  const [months, setMonths] = useState("1");
  const [manual, setManual] = useState(false);
  const [endDate, setEndDate] = useState(() => suggestedRenewalEnd(client, 1));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const base = renewalBase(client);

  useEffect(() => {
    const count = Number(months);
    if (manual || !Number.isInteger(count) || count < 1) return;
    setEndDate(addCalendarMonths(base, count));
  }, [base, manual, months]);

  function submit(event) {
    event.preventDefault();
    const count = Number(months);
    if (!endDate) {
      setError("Yeni bitiş tarihi gerekli.");
      return;
    }
    onSave({
      endDate,
      months: !manual && Number.isInteger(count) && count > 0 ? count : null,
      note,
    });
  }

  return (
    <Modal title="Paketi yenile / uzat" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <p className="text-sm leading-6 text-mist">
          {base === client.endDate
            ? `Paket henüz bitmedi. Süre ${formatDate(client.endDate)} tarihinin üzerine eklenecek.`
            : "Paket bitmiş. Süre bugünün üzerine eklenecek."}{" "}
          Onaydan sonra öğrenci tekrar aktif olur.
        </p>
        <Field label="Uzatılacak ay" hint="Takvim ayı. 31 Ocak bir ay uzayınca 28 veya 29 Şubat olur.">
          <input
            className={inputClass}
            inputMode="numeric"
            value={months}
            onChange={(event) => {
              setManual(false);
              setMonths(event.target.value);
            }}
          />
        </Field>
        <Field label="Yeni bitiş">
          <input
            className={inputClass}
            type="date"
            value={endDate}
            onChange={(event) => {
              setManual(true);
              setEndDate(event.target.value);
            }}
            required
          />
        </Field>
        <Field label="Not" hint="İsteğe bağlı. Geçmişe yazılır.">
          <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {error ? <p className="text-sm text-bad">{error}</p> : null}
        <div className="flex gap-2">
          <button type="button" className={`${buttonSecondary} flex-1`} onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className={`${buttonPrimary} flex-1`}>
            Yenile
          </button>
        </div>
      </form>
    </Modal>
  );
}

function historyLabel(item) {
  if (item.kind === "lesson") return item.note ? `${formatDate(item.date)} — ${item.note}` : formatDate(item.date);
  if (item.kind === "renew") return `Paket yenilendi · yeni bitiş ${formatDate(item.endDate)}`;
  if (item.kind === "freeze") return `Donduruldu · ${item.daysLeft ?? 0} gün sabitlendi`;
  if (item.kind === "resume") return `Devam etti · yeni bitiş ${formatDate(item.endDate)}`;
  return formatDate(item.date);
}

function ClientDetail({ client, onClose, onRemoveLesson }) {
  const [copied, setCopied] = useState(false);
  if (!client) return null;
  const history = [...(client.history || [])].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || b.date.localeCompare(a.date),
  );

  async function copySchedule() {
    const text = scheduleText(client);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
  }

  return (
    <Modal title={client.name} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-mist">{client.packageName}</p>
        {client.group === "private" ? (
          <button type="button" className={buttonPrimary} onClick={copySchedule}>
            {copied ? "Çizelge kopyalandı" : "Çizelgeyi Kopyala"}
          </button>
        ) : null}
        <div>
          <h3 className="text-sm font-semibold">{client.group === "private" ? "Ders geçmişi" : "Paket geçmişi"}</h3>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-mist">Henüz kayıt yok.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {history.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 rounded-2xl border border-line px-3 py-2">
                  <div>
                    <p className="text-sm">{historyLabel(item)}</p>
                    {item.kind !== "lesson" && item.note ? <p className="text-xs text-mist">{item.note}</p> : null}
                    {item.kind !== "lesson" ? <p className="text-xs text-mist">{formatDate(item.date)}</p> : null}
                  </div>
                  {item.kind === "lesson" ? (
                    <button type="button" className={buttonGhost} onClick={() => onRemoveLesson(item.id)}>
                      Sil ve iade et
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
