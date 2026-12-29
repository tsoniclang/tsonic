import { cast, open, Port } from "files";
export function f(n: int32): int32 { const port = unsafe(() => Port.of("a")); return unsafe(() => cast<int32>(n)) + unsafe(() => cast(n)); }