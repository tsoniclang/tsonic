import { size } from "files";
function apply(f: (s: string) => int32): int32 { return f("check"); }
export function run(): int32 { return apply(size); }