import { cast, open, Port } from "files";
function take(port: owned<Port>): int64 { return unsafe(() => port.raw(1)); }
export function f(n: int64): int64 { let last = new Port(); last = unsafe(() => (new Port(n))); return take(unsafe(() => new Port(n))) + unsafe(() => last.raw(2)); }