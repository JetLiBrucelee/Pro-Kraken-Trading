import { createContext, useContext, useState, useEffect, useRef, ReactNode, useCallback } from "react";
import type { User } from "@shared/schema";
import { useLocation } from "wouter";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string, accessCode?: string) => Promise<{ success: boolean; error?: string; requiresAccessCode?: boolean }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_TIMEOUT = 20 * 60 * 1000;
const HEARTBEAT_INTERVAL = 60 * 1000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const lastActivityRef = useRef(Date.now());
  const heartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const [, setLocation] = useLocation();

  const handleLogout = useCallback(async (expired = false) => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      setUser(null);
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
      }
      if (expired) {
        setLocation("/");
      }
    }
  }, [setLocation]);

  const refreshUser = async () => {
    try {
      const res = await fetch("/api/auth/session", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        lastActivityRef.current = Date.now();
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const updateActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
  }, []);

  useEffect(() => {
    refreshUser();
  }, []);

  useEffect(() => {
    if (!user) return;

    const events = ["mousedown", "keydown", "mousemove", "touchstart", "scroll"];
    events.forEach(event => {
      window.addEventListener(event, updateActivity, { passive: true });
    });

    heartbeatRef.current = setInterval(async () => {
      const timeSinceActivity = Date.now() - lastActivityRef.current;
      
      if (timeSinceActivity > SESSION_TIMEOUT) {
        await handleLogout(true);
        return;
      }

      try {
        const res = await fetch("/api/auth/heartbeat", {
          method: "POST",
          credentials: "include",
        });
        
        if (!res.ok) {
          await handleLogout(true);
        }
      } catch {
        await handleLogout(true);
      }
    }, HEARTBEAT_INTERVAL);

    return () => {
      events.forEach(event => {
        window.removeEventListener(event, updateActivity);
      });
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
      }
    };
  }, [user, updateActivity, handleLogout]);

  const login = async (email: string, password: string, accessCode?: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, accessCode }),
      });
      
      const data = await res.json();
      
      if (res.ok) {
        setUser(data.user);
        lastActivityRef.current = Date.now();
        return { success: true };
      } else {
        if (data.requiresAccessCode) {
          return { success: false, error: data.message, requiresAccessCode: true };
        }
        return { success: false, error: data.message || "Login failed" };
      }
    } catch {
      return { success: false, error: "Network error" };
    }
  };

  const logout = async () => {
    await handleLogout(false);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
