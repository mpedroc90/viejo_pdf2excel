/* UserData in the browser's localStorage, one key per part. A missing or unreadable key reads
   as empty; a failed write (storage blocked or full) is ignored. */
import type { Repository } from "./repository.ts";
import type { UserData } from "../types.ts";

/* Changing a key or a format loses what users already saved. */
var KEYS: Record<keyof UserData, string> = {
  aliases: "pdf2excel.alias",
  ignored: "pdf2excel.ignorados",
  reviews: "pdf2excel.revision",
  concepts: "pdf2excel.conceptos",
  examples: "pdf2excel.ejemplos"
};

function read<T extends object>(key: string, def: T): T {
  try {
    var v = JSON.parse(localStorage.getItem(key)!);
    return v && typeof v === "object" && Array.isArray(v) === Array.isArray(def) ? v : def;
  } catch (e) { return def; }
}

export class LocalStorageRepository implements Repository {
  async load(): Promise<UserData> {
    return {
      aliases: read(KEYS.aliases, {}),
      ignored: read<string[]>(KEYS.ignored, []),
      reviews: read(KEYS.reviews, {}),
      concepts: read(KEYS.concepts, {}),
      examples: read(KEYS.examples, {})
    };
  }

  async save(patch: Partial<UserData>): Promise<void> {
    (Object.keys(patch) as (keyof UserData)[]).forEach(function (part) {
      try { localStorage.setItem(KEYS[part], JSON.stringify(patch[part])); } catch (e) {}
    });
  }
}
