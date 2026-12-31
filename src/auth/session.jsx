import { createContext, useContext, useEffect, useState } from "react";
import { api } from "@/api/client";

const Session = createContext(null);

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    api("/auth/session").then((session) => {
      if (active) setUser(session);
    }).catch(console.error).finally(() => {
      if (active) setLoaded(true);
    });
    return () => { active = false; };
  }, []);

  async function signIn(values, register) {
    const session = await api(register ? "/auth/register" : "/auth/login", { method: "POST", body: values });
    setUser(session);
    return session;
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" });
    setUser(null);
  }

  async function setRole(role) {
    setUser(await api("/auth/role", { method: "PATCH", body: { role } }));
  }

  return <Session.Provider value={{ user, isLoaded, isSignedIn: Boolean(user), signIn, signOut, setRole }}>
    {children}
  </Session.Provider>;
}

export const useUser = () => useContext(Session);

export function SignedIn({ children }) {
  return useUser().isSignedIn ? children : null;
}

export function SignedOut({ children }) {
  const { isLoaded, isSignedIn } = useUser();
  return isLoaded && !isSignedIn ? children : null;
}
