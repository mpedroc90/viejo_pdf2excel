/* Where UserData is kept. Asynchronous because a backend will be. */
import type { UserData } from "../types.ts";

export interface Repository {
  load(): Promise<UserData>;
  /* Replaces the parts given; the others stay as saved. */
  save(patch: Partial<UserData>): Promise<void>;
}

/* Applies a change to what is saved right now, not to a copy loaded earlier (another tab may
   have written since). Returns the data with the change, even if it could not be stored. */
export async function update(repo: Repository, change: (data: UserData) => Partial<UserData>): Promise<UserData> {
  var data = await repo.load();
  var patch = change(data);
  await repo.save(patch);
  return { ...data, ...patch };
}
