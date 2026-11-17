import { useState } from "react";
import { mergeLocalData } from "../lib/cloud";
import { decryptVault, readVaultPayload, vaultExists } from "../lib/vault";
import { buttonPrimary, buttonSecondary, Field, inputClass, Modal } from "./ui";

const IMPORTED_FLAG = "kocluk.vault.importedAt";

export function localVaultReady() {
  return vaultExists();
}

export function importBannerVisible() {
  return vaultExists() && !localStorage.getItem(IMPORTED_FLAG);
}

export default function ImportVaultButton({ className, label = "Eski Verileri Buluta Aktar", onDone }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!vaultExists()) return null;

  async function importVault(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const localData = await decryptVault(password, readVaultPayload());
      const result = await mergeLocalData(localData);
      localStorage.setItem(IMPORTED_FLAG, new Date().toISOString());
      setPassword("");
      setOpen(false);
      onDone?.(
        `${result.clients} danışan ve ${result.transactions} kasa hareketi buluta kopyalandı. Telefondaki şifreli kopya yerinde duruyor.`,
      );
    } catch (err) {
      const message = String(err?.message || "");
      setError(message.includes("format") || err?.name === "OperationError" ? "Eski kasa parolası hatalı." : message || "Aktarım tamamlanamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className || buttonPrimary} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <Modal title="Eski verileri aktar" onClose={() => (busy ? null : setOpen(false))}>
          <form className="space-y-4" onSubmit={importVault}>
            <p className="text-sm leading-6 text-mist">
              Bu cihazdaki şifreli kasa okunup buluta kopyalanır. Aynı kayıt iki kez eklenmez. Aktarım, telefondaki
              eski kopyayı silmez.
            </p>
            <Field label="Eski kasa parolası" hint="Uygulamayı daha önce açtığın parola. Hesap şifresi değil.">
              <input
                className={inputClass}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </Field>
            {error ? <p className="text-sm text-bad">{error}</p> : null}
            <div className="flex gap-2">
              <button type="button" className={`${buttonSecondary} flex-1`} disabled={busy} onClick={() => setOpen(false)}>
                Vazgeç
              </button>
              <button type="submit" className={`${buttonPrimary} flex-1`} disabled={busy}>
                {busy ? "Aktarılıyor…" : "Buluta kopyala"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
