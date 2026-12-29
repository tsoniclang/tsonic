import { tied } from "tied";
class B { constructor() {} go<T extends Send>(t: T): void {} }
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function g(b: B, h: H): void { b.go(h); b.go<H>(h); }
export function main(): void {}