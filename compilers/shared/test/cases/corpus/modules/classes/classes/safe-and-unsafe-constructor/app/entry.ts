import { cast, open, Port } from "files";
export function f(n: int64): void { const a = new Port(); const b = unsafe(() => new Port(n)); const c = b; }