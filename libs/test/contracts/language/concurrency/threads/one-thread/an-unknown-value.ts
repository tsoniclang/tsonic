import { Unknown } from "common:interop";
async function pause(): Task<int32> { return 1; }
export async function run(value: owned<Unknown>): Task<int32> { const n = await pause(); return is<string>(value) ? 1 : n; }