import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
class B<T extends Send> { constructor() {} }
function g(): void { const b: B<H> | null = null; }
export function main(): void {}