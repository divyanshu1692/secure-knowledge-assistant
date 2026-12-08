const API_BASE = import.meta.env.VITE_API_BASE?.replace(/\/$/, "") ?? "/api";

export async function askQuestion(apiKey, question) {
  const response = await fetch(`${API_BASE}/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({ question })
  });

  const payload = await response.json().catch(() => ({}));

  if (response.status === 401) {
    throw new Error("Unauthorized — check your API key.");
  }
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed (${response.status})`);
  }

  return payload;
}