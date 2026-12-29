import { cast, open, Port } from "files";
class Own { constructor(n: int64) {} }
export function f(n: int64): Own { return unsafe(() => new Own(n)); }