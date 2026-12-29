import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
class B<T extends Send> { constructor() {} }
function f(b: B<H>): void { }
export function main(): void {}