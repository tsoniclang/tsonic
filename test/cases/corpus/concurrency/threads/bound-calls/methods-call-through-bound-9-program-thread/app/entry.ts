import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
class I { constructor() {} run(k: () => void): void { tied(); k(); } }
function two<T extends Send, U extends Send>(t: T, u: U): void {}
function f(a: H, b: I): void { two(a, b); }
export function main(): void {}