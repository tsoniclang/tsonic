import { Mutex } from "common:mutex";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function eatP(p: owned<P>): void {}
function f(m: Mutex<P>): void { let a = m.lock(); eatP(move(a.value)); }
export function main(): void {}