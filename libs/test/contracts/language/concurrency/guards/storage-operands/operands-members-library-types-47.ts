import { Arc } from "common:arc";
function f(s: Arc<int32 | null>): int32 { if (s.value !== null) { return s.value; } return 1; }
export function main(): void {}