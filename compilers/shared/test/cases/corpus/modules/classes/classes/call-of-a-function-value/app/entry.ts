import { cast, open, Port } from "files";
export function f(use: () => int64): int64 { return unsafe(() => use()); }