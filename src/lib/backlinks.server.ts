import { readBacklinkResponse } from "./backlinks";

export async function requestBacklinks<T>(endpoint: string, task: Record<string, unknown>): Promise<T[]> {
  const login = process.env.DATAFORSEO_LOGIN;
  const password = process.env.DATAFORSEO_PASSWORD;
  if (!login || !password) throw new Error("De DataForSEO-inloggegevens ontbreken.");
  const response = await fetch(`https://api.dataforseo.com/v3/backlinks/${endpoint}/live`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${login}:${password}`).toString("base64")}`, "Content-Type": "application/json" },
    body: JSON.stringify([task]),
    signal: AbortSignal.timeout(45000),
  });
  const text = await response.text();
  if (!response.ok) {
    console.error(`DataForSEO backlinks [${response.status}]: ${text}`);
    throw new Error(`DataForSEO ${response.status}: ${text.slice(0, 500)}`);
  }
  try { return readBacklinkResponse<T>(JSON.parse(text)); } catch (error) {
    console.error("DataForSEO backlinks:", text);
    throw error;
  }
}