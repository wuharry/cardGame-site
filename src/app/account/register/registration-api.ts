import { ORIGIN, PUBLIC_KEY } from "@/data/supabase";

export class RegistrationError extends Error {
  constructor(message: string, readonly rateLimited = false) {
    super(message);
  }
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const options = {
  method: "POST", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
} as const;

async function request(action: "otp" | "verify", body: object) {
  const response = await fetch(`${ORIGIN}/auth/v1/${action}`, {
    ...options,
    headers: { apikey: PUBLIC_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 429) {
    throw new RegistrationError(action === "otp"
      ? "寄送次數過多。若已收到信，請使用最新一封的驗證碼，或稍後再寄。"
      : "嘗試次數過多，請稍後再驗證。", true);
  }
  if (!response.ok) {
    if (action === "verify" && [400, 403, 422].includes(response.status)) {
      throw new RegistrationError("驗證碼錯誤或已過期，請確認最新一封信的數字。");
    }
    throw new RegistrationError(action === "otp" && [400, 422].includes(response.status)
      ? "無法寄送驗證碼，請確認信箱地址後再試。" : "帳號服務暫時無法使用，請稍後再試。");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data) || "error" in data || "error_code" in data) {
    throw new RegistrationError("無法確認服務回覆，請稍後再試。");
  }
  return data;
}

// Same passwordless account flow as the game. No deletion or admin email context.
export async function sendCode(email: string) {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RegistrationError("請輸入完整的電子信箱地址。");
  }
  await request("otp", { email, create_user: true });
}

export async function verifyCode(email: string, code: string) {
  if (!/^(?:[0-9]{6}|[0-9]{8})$/.test(code)) {
    throw new RegistrationError("請輸入信中的 6 或 8 位數字。");
  }
  const data = await request("verify", { email, token: code, type: "email" }) as {
    access_token?: unknown;
    expires_in?: unknown;
    user?: { id?: unknown; email?: unknown };
  };
  const token = data.access_token;
  const validToken = typeof token === "string" && token.length <= 8192 && /^[\w.-]+$/.test(token);
  // Registration doesn't need a web session. Revoke only this temporary session,
  // never the player's game sessions. Don't persist a token even if logout fails.
  if (validToken) {
    void fetch(`${ORIGIN}/auth/v1/logout?scope=local`, {
      ...options,
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000), keepalive: true,
    }).catch(() => {});
  }
  if (!validToken || typeof data.expires_in !== "number" || !(data.expires_in > 0)
    || typeof data.user?.id !== "string" || !uuid.test(data.user.id)
    || typeof data.user.email !== "string" || data.user.email.toLowerCase() !== email) {
    throw new RegistrationError("無法確認驗證結果，請重新申請驗證碼，或回遊戲登入。");
  }
}
