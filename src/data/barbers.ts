export interface PublicBarber {
  id: string;
  name: string;
  calUsername: string;
}

const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;

function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "dj")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "frizer"
  );
}

/**
 * VITE_CAL_BARBERS is a JSON list of {"name","calUsername"}; renaming a barber
 * is an env change plus rebuild. Invalid entries are skipped, and an empty or
 * invalid list falls back to the single VITE_CAL_USERNAME.
 */
export function parsePublicBarbers(raw: string | undefined, fallbackUsername: string | undefined): PublicBarber[] {
  const barbers: PublicBarber[] = [];
  const text = raw?.trim();
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (!entry || typeof entry !== "object") continue;
          const { name, calUsername } = entry as Record<string, unknown>;
          if (typeof name !== "string" || typeof calUsername !== "string") continue;
          const cleanName = name.trim();
          const username = calUsername.trim().replace(/^https?:\/\/cal\.com\//i, "").replace(/\/+$/, "");
          if (!cleanName || !USERNAME_PATTERN.test(username)) continue;
          if (barbers.some((b) => b.calUsername === username)) continue;
          let id = slugify(cleanName);
          while (barbers.some((b) => b.id === id)) id = `${id}-2`;
          barbers.push({ id, name: cleanName, calUsername: username });
        }
      }
    } catch {
      console.warn("VITE_CAL_BARBERS is not valid JSON; falling back to VITE_CAL_USERNAME.");
    }
  }
  if (barbers.length > 0) return barbers;

  const single = fallbackUsername?.trim();
  return single && USERNAME_PATTERN.test(single) ? [{ id: "studio", name: "", calUsername: single }] : [];
}

export const PUBLIC_BARBERS: PublicBarber[] = parsePublicBarbers(
  import.meta.env?.VITE_CAL_BARBERS as string | undefined,
  import.meta.env?.VITE_CAL_USERNAME as string | undefined,
);
