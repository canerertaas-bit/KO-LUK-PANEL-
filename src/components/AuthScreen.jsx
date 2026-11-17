import { useState } from "react";
import { buttonPrimary, Field, inputClass } from "./ui";

export default function AuthScreen({ busy, error, notice, onSignIn, onSignUp, onForgot }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [localError, setLocalError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    setLocalError("");
    const mail = email.trim();
    if (!mail) {
      setLocalError("Mail gerekli.");
      return;
    }
    if (password.length < 6) {
      setLocalError("Şifre en az 6 karakter olmalı.");
      return;
    }
    if (creating) onSignUp(mail, password);
    else onSignIn(mail, password);
  }

  function forgot() {
    setLocalError("");
    const mail = email.trim();
    if (!mail) {
      setLocalError("Şifre sıfırlama için önce mail yaz.");
      return;
    }
    onForgot(mail);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <section className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gold font-display text-2xl text-ink">K</span>
          <h1 className="mt-4 font-display text-4xl">Koçluk</h1>
        </div>
        <form className="space-y-4 rounded-[28px] border border-line bg-panel/90 p-6 shadow-2xl" onSubmit={handleSubmit}>
          <Field label="Mail">
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field label="Şifre">
            <input
              className={inputClass}
              type="password"
              autoComplete={creating ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          {notice ? <p className="text-sm text-gold">{notice}</p> : null}
          {localError || error ? <p className="text-sm text-bad">{localError || error}</p> : null}
          <button className={`${buttonPrimary} w-full`} type="submit" disabled={busy}>
            {busy ? "Bekleniyor…" : creating ? "Hesap oluştur" : "Giriş Yap"}
          </button>
          <button className="w-full py-1 text-sm text-mist hover:text-paper" type="button" onClick={forgot} disabled={busy}>
            Şifremi Unuttum
          </button>
        </form>
        <button
          type="button"
          className="mx-auto mt-6 block text-xs text-mist/80 underline-offset-4 hover:text-paper hover:underline"
          onClick={() => {
            setLocalError("");
            setCreating((value) => !value);
          }}
        >
          {creating ? "Giriş yap" : "Hesap oluştur"}
        </button>
      </section>
    </main>
  );
}
