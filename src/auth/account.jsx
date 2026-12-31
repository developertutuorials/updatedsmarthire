import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "./session";

export function AccountForm({ onClose }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const { signIn } = useUser();
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");
    try {
      const user = await signIn(values, register);
      onClose();
      navigate(user.role ? "/jobs" : "/onboarding");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-background border rounded-xl p-6 w-full max-w-sm mx-4 flex flex-col gap-4" aria-label={register ? "Create account" : "Sign in"}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{register ? "Create account" : "Sign in"}</h2>
        <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
      </div>
      {register && <label>Full name<Input name="fullName" autoComplete="name" required maxLength={100} /></label>}
      <label>Email<Input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<Input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={8} maxLength={128} /></label>
      {error && <p role="alert" className="text-red-500">{error}</p>}
      <Button type="submit" disabled={pending}>{register ? "Create account" : "Sign in"}</Button>
      <Button type="button" variant="ghost" disabled={pending} onClick={() => { setError(""); setRegister(!register); }}>
        {register ? "Already have an account? Sign in" : "Create an account"}
      </Button>
    </form>
  );
}

export function AccountButton() {
  const { signOut } = useUser();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  return <>
    <Button variant="outline" onClick={async () => {
      setError("");
      try {
        await signOut();
        navigate("/");
      } catch (failure) {
        setError(failure.message);
      }
    }}>Sign out</Button>
    {error && <p role="alert" className="text-red-500">{error}</p>}
  </>;
}
