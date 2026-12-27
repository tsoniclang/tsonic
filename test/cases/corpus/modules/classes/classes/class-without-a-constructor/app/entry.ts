import { cast, open, Port } from "files";
class Own { }
export function f(n: int64): Own { return unsafe(() => new Own()); }