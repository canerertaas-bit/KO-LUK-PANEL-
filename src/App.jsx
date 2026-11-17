import { useEffect, useState } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as firebaseSignOut } from "firebase/auth";
import AuthScreen from "./components/AuthScreen";
import ClientsView from "./components/ClientsView";
import FinanceView from "./components/FinanceView";
import { IconPeople, IconWallet } from "./components/Icons";
import ImportVaultButton, { importBannerVisible } from "./components/ImportVaultButton";
import SettingsSheet from "./components/SettingsSheet";
import { buttonGhost } from "./components/ui";
import { downloadWorkbook } from "./lib/exportExcel";
import { auth, firebaseConfigured } from "./lib/firebase";
import { useWorkspace } from "./lib/useWorkspace";

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("clients");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const workspace = useWorkspace(Boolean(user));

  useEffect(() => {
    if (!auth) {
      setBooting(false);
      return undefined;
    }
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setBooting(false);
    });
  }, []);

  async function runAuth(action) {
    if (!auth) {
      setAuthError("Firebase anahtarları henüz .env dosyasında yok.");
      return;
    }
    setBusy(true);
    setAuthError("");
    setNotice("");
    try {
      await action();
    } catch (err) {
      setAuthError(translateAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  function signIn(email, password) {
    return runAuth(() => signInWithEmailAndPassword(auth, email, password));
  }

  function signUp(email, password) {
    return runAuth(() => createUserWithEmailAndPassword(auth, email, password));
  }

  function forgot(email) {
    return runAuth(async () => {
      await sendPasswordResetEmail(auth, email);
      setNotice("Şifre sıfırlama maili gönderildi. Gelen kutunu kontrol et.");
    });
  }

  async function signOut() {
    setSettingsOpen(false);
    if (auth) await firebaseSignOut(auth);
  }

  if (booting) {
    return <main className="grid min-h-dvh place-items-center text-sm text-mist">Oturum kontrol ediliyor…</main>;
  }

  if (!user) {
    return (
      <AuthScreen
        busy={busy}
        error={authError || (!firebaseConfigured ? "Firebase anahtarları .env dosyasında eksik. Giriş düzeni hazır." : "")}
        notice={notice}
        onSignIn={signIn}
        onSignUp={signUp}
        onForgot={forgot}
      />
    );
  }

  if (!workspace.ready) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center text-sm text-mist">
        <div className="max-w-sm space-y-3">
          <p>Kayıtlar yükleniyor…</p>
          <button type="button" className={`${buttonGhost} mx-auto`} onClick={signOut}>
            Çıkış yap
          </button>
        </div>
      </main>
    );
  }

  const nav = [
    { id: "clients", label: "Danışanlar", icon: IconPeople },
    { id: "finance", label: "Kasa", icon: IconWallet },
  ];

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden border-r border-line bg-panel/80 md:flex md:flex-col md:px-4 md:py-6">
        <div className="px-2">
          <p className="text-[11px] uppercase tracking-[0.22em] text-gold">{workspace.live ? "Canlı eşleşme" : "Bağlanıyor"}</p>
          <h1 className="mt-2 font-display text-3xl leading-tight">{workspace.data.brandName}</h1>
          <p className="mt-2 truncate text-xs text-mist">{user.email}</p>
        </div>
        <nav className="mt-8 space-y-1">
          {nav.map((item) => (
            <NavButton key={item.id} item={item} active={tab === item.id} onClick={() => setTab(item.id)} />
          ))}
        </nav>
        <div className="mt-auto space-y-2 px-2">
          <button type="button" className={`${buttonGhost} w-full justify-start`} onClick={() => downloadWorkbook(workspace.data)}>
            Excel yedeği
          </button>
          <button type="button" className={`${buttonGhost} w-full justify-start`} onClick={() => setSettingsOpen(true)}>
            Ayarlar
          </button>
          <button type="button" className={`${buttonGhost} w-full justify-start`} onClick={signOut}>
            Çıkış yap
          </button>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-20 border-b border-line/80 bg-ink/85 px-4 py-3 backdrop-blur md:px-8">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.18em] text-gold">
                {workspace.live ? "Anlık eşleşme açık" : "Bağlantı yenileniyor"}
              </p>
              <h1 className="truncate font-display text-2xl md:hidden">{workspace.data.brandName}</h1>
              <p className="hidden text-sm text-mist md:block">
                {tab === "clients" ? "Müşteri ve paketler" : "Gelir, gider ve net sonuç"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {importBannerVisible() ? (
                <ImportVaultButton className={buttonGhost} label="Eski verileri aktar" onDone={setNotice} />
              ) : null}
              <button type="button" className={`${buttonGhost} md:hidden`} onClick={() => setSettingsOpen(true)}>
                Ayarlar
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 pb-28 md:px-8 md:pb-10">
          {workspace.error ? <p className="mb-4 text-sm text-bad">{workspace.error}</p> : null}
          {notice ? <p className="mb-4 text-sm text-good">{notice}</p> : null}
          {importBannerVisible() ? (
            <div className="mb-4 rounded-3xl border border-gold/40 bg-gold/10 px-4 py-4">
              <p className="text-sm leading-6 text-paper">
                Bu cihazda eski kayıtlar duruyor. Buluta kopyalanınca danışanlar ve kasa ortak hesaba geçer. Telefondaki
                kopya silinmez.
              </p>
              <div className="mt-3">
                <ImportVaultButton label="Eski Verileri Buluta Aktar" onDone={setNotice} />
              </div>
            </div>
          ) : null}
          {tab === "clients" ? (
            <ClientsView clients={workspace.data.clients} onCommit={workspace.commit} />
          ) : (
            <FinanceView data={workspace.data} onCommit={workspace.commit} />
          )}
        </main>

        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink/95 px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur md:hidden">
          <div className="mx-auto grid max-w-lg grid-cols-2 gap-2">
            {nav.map((item) => (
              <NavButton key={item.id} item={item} active={tab === item.id} onClick={() => setTab(item.id)} compact />
            ))}
          </div>
        </nav>
      </div>

      {settingsOpen ? (
        <SettingsSheet
          data={workspace.data}
          email={user.email}
          onClose={() => setSettingsOpen(false)}
          onCommit={workspace.commit}
          onSignOut={signOut}
          onImported={setNotice}
        />
      ) : null}
    </div>
  );
}

function NavButton({ item, active, onClick, compact }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm font-medium transition ${
        compact ? "justify-center" : ""
      } ${active ? "bg-gold text-ink" : "text-mist hover:bg-white/5 hover:text-paper"}`}
    >
      <Icon className="h-5 w-5" />
      {item.label}
    </button>
  );
}

function translateAuthError(err) {
  const code = String(err?.code || "");
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
    return "Mail veya şifre hatalı.";
  }
  if (code.includes("email-already-in-use")) return "Bu mail zaten kayıtlı. Giriş yap.";
  if (code.includes("invalid-email")) return "Mail adresi geçersiz.";
  if (code.includes("weak-password")) return "Şifre en az 6 karakter olmalı.";
  if (code.includes("too-many-requests")) return "Çok fazla deneme oldu. Birkaç dakika sonra yeniden dene.";
  if (code.includes("operation-not-allowed")) return "Firebase konsolunda Email/Password girişi kapalı.";
  return err?.message || "İşlem tamamlanamadı.";
}
