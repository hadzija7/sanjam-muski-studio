export type Env = Record<string, string | undefined>;

export function envFlag(env: Env, key: string): boolean {
  return /^(1|true|yes|da)$/i.test(env[key]?.trim() ?? "");
}

export function isProductionDeployment(env: Env): boolean {
  return env.VERCEL_ENV === "production";
}
