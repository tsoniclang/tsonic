import { size } from "./native.ts";
import { Owner } from "files";
function use(f: () => int32): int32 { return f(); }
function wrap<T>(): int32 { return use(() => size<T>()); }
export function run(): int32 { return wrap<Owner>(); }