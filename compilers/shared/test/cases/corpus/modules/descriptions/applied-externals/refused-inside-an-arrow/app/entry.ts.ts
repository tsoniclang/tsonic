import { make } from "./native.ts";
import { Owner } from "files";
function use(f: () => int32): int32 { return f(); }
export function run(): int32 { return use(() => { const o = make<Owner>(); return 1; }); }