import { Arc } from "common:arc";
function f(s: Arc<() => int32>): int32 { return s.value(); }
export function main(): void {}