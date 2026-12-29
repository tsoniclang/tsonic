import { cast, open, Port } from "files";
export function f(n: int64): Port { return unsafe(() => new Port(n, n)); }