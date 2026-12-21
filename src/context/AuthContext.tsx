// src/context/AuthContext.tsx
import { apiUrl, TOKEN_KEY } from "@/api/client";
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { registerForPushNotificationsAsync } from "@/utils/notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";
const PUSH_TOKEN_KEY = "tetari_push_token";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role?: string;
  avatar?: string;
}

interface LoginResult {
  success: boolean;
  message?: string;
}

interface AuthContextType {
  ready: boolean;
  token: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  register: (
    name: string,
    email: string,
    phone: string,
    password: string,
  ) => Promise<LoginResult>;
  updateUser: (updatedUser: Partial<AuthUser>) => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

/** Normalize the user object from any common backend shape */
const normalizeUser = (raw: any): AuthUser | null => {
  if (!raw || typeof raw !== "object") return null;

  const u = raw.user ?? raw.data?.user ?? raw.data ?? raw;

  if (!u || typeof u !== "object") return null;

  // Require at least an id and email to consider it a valid user
  const id = u.id ?? u._id;
  const email = u.email;
  if (!id || !email) return null;

  return {
    id: String(id),
    name: u.name ?? u.fullName ?? "Guest User",
    email: String(email),
    phone: u.phone,
    role: u.role,
    avatar: u.avatar ?? u.image,
  };
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  // ---------- Fetch current user from server ----------
  // Used on boot (to validate stored token) and after profile updates.
  const fetchCurrentUser = useCallback(
    async (activeToken: string): Promise<AuthUser | null> => {
      try {
        const res = await fetch(apiUrl("/auth/me"), {
          headers: { Authorization: `Bearer ${activeToken}` },
        });

        if (res.ok) {
          const data = await res.json();
          return normalizeUser(data);
        }

        return null;
      } catch {
        return null;
      }
    },
    [],
  );

  // ---------- Boot: load stored token + user ----------
  useEffect(() => {
    (async () => {
      try {
        const storedToken = await SecureStore.getItemAsync(TOKEN_KEY);
        if (!storedToken) return;

        const res = await fetch(apiUrl("/auth/me"), {
          headers: { Authorization: `Bearer ${storedToken}` },
        });

        if (res.ok) {
          const data = await res.json();
          const normalized = normalizeUser(data);

          if (normalized?.role === "customer") {
            setUser(normalized);
            setToken(storedToken);
          } else {
            await SecureStore.deleteItemAsync(TOKEN_KEY);
            await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
            setUser(null);
            setToken(null);
          }
        } else if (res.status === 401) {
          await SecureStore.deleteItemAsync(TOKEN_KEY);
          await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
          setUser(null);
          setToken(null);
        }
        // For other server errors, do not restore the token.
      } catch (err) {
        console.warn("Auth boot error:", err);
        // Do not restore an unverified token.
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // ---------- Register device for push notifications ----------
  useEffect(() => {
    if (!ready || !token || !user?.id) return;

    let cancelled = false;

    const registerDevice = async () => {
      try {
        const expoPushToken = await registerForPushNotificationsAsync();

        if (!expoPushToken || cancelled) return;

        const response = await fetch(apiUrl("/notifications/register"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            expoPushToken,
            platform: Platform.OS === "ios" ? "ios" : "android",
            deviceName: Device.deviceName ?? "Unknown device",
          }),
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          console.warn("Device token registration failed:", data.message);
          return;
        }

        if (!cancelled) {
          await SecureStore.setItemAsync(PUSH_TOKEN_KEY, expoPushToken);
          console.log("TetariSTORE device registered for notifications.");
        }
      } catch (error) {
        console.error("Device notification registration error:", error);
      }
    };

    void registerDevice();

    return () => {
      cancelled = true;
    };
  }, [ready, token, user?.id]);

  // ---------- Login ----------
  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      try {
        const res = await fetch(apiUrl("/auth/login"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          return {
            success: false,
            message: data.message || "Invalid email or password",
          };
        }

        const newToken: string | undefined = data.token;
        if (!newToken) {
          return { success: false, message: "No token in response" };
        }

        const normalized = normalizeUser(data);

        if (normalized?.role !== "customer") {
          return {
            success: false,
            message: "Admin accounts cannot log in to the customer app.",
          };
        }

        await SecureStore.setItemAsync(TOKEN_KEY, newToken);
        setToken(newToken);
        setUser(normalized);

        return { success: true };
      } catch (err) {
        return {
          success: false,
          message: err instanceof Error ? err.message : "Network error",
        };
      }
    },
    [],
  );

  // ---------- Register ----------
  const register = async (
    name: string,
    email: string,
    phone: string,
    password: string,
  ): Promise<LoginResult> => {
    try {
      const response = await fetch(apiUrl("/auth/register"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          message: data.message || "Registration failed",
        };
      }

      if (!data.token) {
        return {
          success: false,
          message:
            "Account created, but authentication token was not received.",
        };
      }

      const normalized = normalizeUser(data);

      if (normalized?.role !== "customer") {
        return {
          success: false,
          message: "Only customer accounts are allowed in this app.",
        };
      }

      await SecureStore.setItemAsync(TOKEN_KEY, data.token);
      setToken(data.token);
      setUser(normalized);

      return { success: true };
    } catch (error) {
      console.error("Registration error:", error);

      return {
        success: false,
        message: "Unable to connect. Please try again.",
      };
    }
  };

  // ---------- Logout ----------
  const logout = useCallback(async () => {
    try {
      if (token) {
        // Unregister this device from push notifications
        const expoPushToken = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);

        if (expoPushToken) {
          await fetch(apiUrl("/notifications/unregister"), {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ expoPushToken }),
          }).catch((error) => {
            console.warn("Device unregistration failed:", error);
          });
        }

        // Existing backend logout
        await fetch(apiUrl("/auth/logout"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }).catch(() => {});
      }
    } finally {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);

      setToken(null);
      setUser(null);
    }
  }, [token]);

  // ---------- Update in-memory user (local patch) ----------
  // Use this when the caller already has the fresh shape (e.g. from PATCH response).
  const updateUser = useCallback((updatedUser: Partial<AuthUser>) => {
    setUser((currentUser) => {
      if (!currentUser) return currentUser;

      return {
        ...currentUser,
        ...updatedUser,
      };
    });
  }, []);

  // ---------- Refresh user from server ----------
  // Call this after PATCH /auth/me to guarantee context matches backend.
  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    if (!token) return null;

    const fresh = await fetchCurrentUser(token);

    if (fresh?.role === "customer") {
      setUser(fresh);
      return fresh;
    }

    await logout();
    return null;
  }, [token, fetchCurrentUser]);

  return (
    <AuthContext.Provider
      value={{
        ready,
        token,
        user,
        isAuthenticated: !!token,
        login,
        register,
        logout,
        updateUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
