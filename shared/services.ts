import { SERVICES, STUDIO } from "../src/data/studio.js";
import type { StaffService } from "./types.js";

export interface CatalogService extends StaffService {
  /** Cal.com event type slug used to auto-match event types. */
  calSlug: string;
}

export const STAFF_SERVICES: CatalogService[] = SERVICES.map((s) => ({
  id: s.id,
  name: s.sr.name,
  durationMin: s.durationMin,
  calSlug: s.calSlug,
}));

export function findService(id: string): CatalogService | undefined {
  return STAFF_SERVICES.find((s) => s.id === id);
}

export const SHOP = {
  name: STUDIO.name,
  address: STUDIO.address,
  phoneDisplay: STUDIO.phoneDisplay,
};
