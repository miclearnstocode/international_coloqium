export const API = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export async function apiFetch(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const request = () => fetch(`${API}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  let response = await request();
  const canRefresh =
    typeof window !== "undefined"
    && response.status === 401
    && path !== "/api/login"
    && path !== "/api/register"
    && path !== "/api/refresh"
    && path !== "/api/logout";

  if (canRefresh) {
    const refreshResponse = await fetch(`${API}/api/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    if (refreshResponse.ok) response = await request();
  }

  return response;
}