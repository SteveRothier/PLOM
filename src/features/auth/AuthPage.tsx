import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Banner } from "../../components/layout/Chrome";
import { Button } from "../../components/ui/Button";
import { Field, TextInput } from "../../components/ui/Field";
import { authErrorMessage } from "../../services/authErrors";
import { getSupabase } from "../../services/supabase";

export function AuthPage() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (password.length < 6) {
      setError(t("auth.weak"));
      return;
    }
    setWorking(true);
    const supabase = getSupabase();
    if (mode === "sign-up") {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username: username.trim() } },
      });
      setWorking(false);
      if (signUpError) {
        setError(t(authErrorMessage(signUpError)));
        return;
      }
      if (!data.session) setNotice(t("auth.confirmEmail"));
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setWorking(false);
    if (signInError) setError(t(authErrorMessage(signInError)));
  }

  const signingUp = mode === "sign-up";

  return (
    <main className="flex min-h-svh items-center justify-center bg-paper px-6 py-16">
      <div className="w-full max-w-sm">
        <p className="font-reading text-4xl tracking-[0.18em]">PLOM</p>
        <p className="mt-3 text-sm text-muted">{t("app.slogan")}</p>
        <h1 className="mt-10 font-reading text-3xl">{signingUp ? t("auth.signUp") : t("auth.signIn")}</h1>
        <form className="mt-8 space-y-4" onSubmit={(event) => void onSubmit(event)}>
          {signingUp ? (
            <Field label={t("auth.username")} hint={t("auth.usernameHint")}>
              <TextInput
                value={username}
                autoComplete="nickname"
                onChange={(event) => setUsername(event.target.value)}
              />
            </Field>
          ) : null}
          <Field label={t("auth.email")}>
            <TextInput
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field label={t("auth.password")}>
            <TextInput
              type="password"
              required
              autoComplete={signingUp ? "new-password" : "current-password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          {error ? <Banner>{error}</Banner> : null}
          {notice ? <p className="text-sm text-muted">{notice}</p> : null}
          <Button type="submit" className="w-full" disabled={working}>
            {working ? t("auth.working") : signingUp ? t("auth.submitSignUp") : t("auth.submitSignIn")}
          </Button>
        </form>
        <button
          type="button"
          className="mt-6 text-sm text-muted hover:text-ink"
          onClick={() => {
            setMode(signingUp ? "sign-in" : "sign-up");
            setError("");
            setNotice("");
          }}
        >
          {signingUp ? t("auth.haveAccount") : t("auth.needAccount")}
        </button>
      </div>
    </main>
  );
}
