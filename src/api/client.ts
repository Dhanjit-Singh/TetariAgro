import * as SecureStore from "expo-secure-store";

export const TOKEN_KEY = "auth_token";

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://10.148.240.164:5000/api";

export const apiUrl = (path: string) =>
  `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export const getAuthToken = async (): Promise<string | null> => {
  return SecureStore.getItemAsync(TOKEN_KEY);
};

export const authedFetch = async (
  path: string,
  init: RequestInit = {},
): Promise<Response> => {
  // const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const token = await getAuthToken();

  return fetch(apiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
};
