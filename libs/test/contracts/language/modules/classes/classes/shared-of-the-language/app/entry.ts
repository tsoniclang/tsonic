import { Arc } from "common:arc";
import { cast, open, Port } from "files";
export function f(n: int64): void { const a = unsafe(() => new Arc<int64>(n)); }