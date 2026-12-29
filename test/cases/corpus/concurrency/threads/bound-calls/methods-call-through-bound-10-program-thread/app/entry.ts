import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function two<T extends Send>(n: int32, t: T): void {}
function f(a: H): void { two(1, a); }
export function main(): void {}