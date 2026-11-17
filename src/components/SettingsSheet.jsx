import { useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { downloadWorkbook } from "../lib/exportExcel";
import { auth } from "../lib/firebase";
import { eraseVault, vaultExists } from "../lib/vault";
import ImportVaultButton from "./ImportVaultButton";
import { buttonDanger, buttonPrimary, buttonSecondary, Field, inputClass, Modal } from "./ui";

export default function SettingsSheet({ data, email, onClose, onCommit, onSignOut, onImported }) {
  const [brand, setBrand] = useState(data.brandName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [eraseText, setEraseText] = useState("");
  const [busy, setBusy] = useState(false);

  function saveBrand(event) {
    event.preventDefault();
    const brandName = brand.trim() || "Koçluk Paneli";
    onCommit((current) => ({ ...current, brandName }));
    setMessage("Marka adı kaydedildi. Diğer telefonlarda da güncellenir.");
    setError("");
  }

  async function changePassword(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (nextPassword.length < 8) {
      setError("Yeni şifre en az 8 karakter olmalı.");
      return;
    }
    if (nextPassword !== confirmPassword) {
      setError("Yeni şifreler eşleşmiyor.");
      return;
    }
    setBusy(true);
    try {
      const credential = EmailAuthProvider.credential(email, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, nextPassword);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setMessage("Hesap şifresi değişti. Eşinin telefonunda da bu yeni şifre geçerli.");
    } catch {
      setError("Mevcut şifre hatalı veya şifre güncellenemedi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Ayarlar" onClose={onClose}>
      <div className="space-y-8">
        <form className="space-y-3" onSubmit={saveBrand}>
          <Field label="Marka adı" hint="Her iki telefonda da aynı başlık görünür.">
            <input className={inputClass} value={brand} onChange={(event) => setBrand(event.target.value)} />
          </Field>
          <button type="submit" className={buttonPrimary}>
            Markayı kaydet
          </button>
        </form>

        <div className="space-y-3 border-t border-line pt-6">
          <h3 className="font-display text-2xl">Excel yedeği</h3>
          <p className="text-sm leading-6 text-mist">
            Danışanlar ve kasa hareketleri tek dosyada, iki sayfa halinde iner. İstediğin zaman bilgisayarına arşivle.
          </p>
          <button type="button" className={buttonSecondary} onClick={() => downloadWorkbook(data)}>
            Tüm Verileri Excel/CSV Olarak İndir
          </button>
        </div>

        {vaultExists() ? (
          <div className="space-y-3 border-t border-line pt-6">
            <h3 className="font-display text-2xl">Bu cihazdaki eski kasa</h3>
            <p className="text-sm leading-6 text-mist">
              Kayıtlar hâlâ bu telefonun hafızasında şifreli duruyor. Aktarım onları silmez; aynı kimlikli kayıtlar
              ikinci kez çoğalmaz.
            </p>
            <ImportVaultButton
              className={buttonSecondary}
              onDone={(text) => {
                setMessage(text);
                onImported(text);
              }}
            />
          </div>
        ) : null}

        <form className="space-y-3 border-t border-line pt-6" onSubmit={changePassword}>
          <h3 className="font-display text-2xl">Hesap şifresi</h3>
          <p className="text-sm text-mist">{email}</p>
          <Field label="Mevcut şifre">
            <input
              className={inputClass}
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
          </Field>
          <Field label="Yeni şifre">
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              value={nextPassword}
              onChange={(event) => setNextPassword(event.target.value)}
            />
          </Field>
          <Field label="Yeni şifreyi tekrarla">
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </Field>
          <button type="submit" className={buttonSecondary} disabled={busy}>
            {busy ? "Güncelleniyor…" : "Şifreyi güncelle"}
          </button>
        </form>

        <div className="space-y-3 border-t border-line pt-6">
          <button type="button" className={buttonSecondary} onClick={onSignOut}>
            Çıkış yap
          </button>
          {vaultExists() ? (
            <>
              <Field label="Yalnızca bu cihazdaki eski şifreli kopyayı silmek için SIL yaz">
                <input className={inputClass} value={eraseText} onChange={(event) => setEraseText(event.target.value)} />
              </Field>
              <p className="text-xs leading-5 text-mist">
                Buluttaki danışanlara ve kasaya dokunmaz. Aktarımın göründüğünden emin olmadan kullanma.
              </p>
              <button
                type="button"
                className={buttonDanger}
                disabled={eraseText !== "SIL"}
                onClick={() => {
                  eraseVault();
                  setEraseText("");
                  setMessage("Eski şifreli kopya bu cihazdan silindi. Bulut kayıtları duruyor.");
                }}
              >
                Eski kopyayı bu cihazdan sil
              </button>
            </>
          ) : null}
        </div>
        {message ? <p className="text-sm text-good">{message}</p> : null}
        {error ? <p className="text-sm text-bad">{error}</p> : null}
      </div>
    </Modal>
  );
}
