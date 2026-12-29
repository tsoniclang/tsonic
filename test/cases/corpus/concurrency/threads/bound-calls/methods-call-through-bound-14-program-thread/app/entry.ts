import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
class B<T extends Send> { constructor() {} }
class C { b: B<H> | null; constructor() { this.b = null; } }
export function main(): void {}