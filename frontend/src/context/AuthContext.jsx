import { createContext, useContext, useState } from "react";
import { api } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem("banao_user");
    return stored ? JSON.parse(stored) : null;
  });

  function persist(token, user) {
    localStorage.setItem("banao_token", token);
    localStorage.setItem("banao_user", JSON.stringify(user));
    setUser(user);
  }

  async function login(email, password) {
    const { data } = await api.post("/api/auth/login", { email, password });
    persist(data.token, data.user);
  }

  async function signup(email, password, name) {
    const { data } = await api.post("/api/auth/signup", { email, password, name });
    persist(data.token, data.user);
  }

  function logout() {
    localStorage.removeItem("banao_token");
    localStorage.removeItem("banao_user");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
