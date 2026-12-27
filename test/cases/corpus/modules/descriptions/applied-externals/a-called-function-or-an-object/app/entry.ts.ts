import { take } from "./native.ts";
class A { n: int32; constructor() { this.n = 1; } }
export function run(): void { take<(() => void) | A>(new A()); }