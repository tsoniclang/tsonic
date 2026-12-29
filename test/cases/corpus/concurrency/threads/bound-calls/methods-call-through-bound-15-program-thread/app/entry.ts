import { tied } from "tied";
class H<X> { constructor() {} run(k: () => void): void { tied(); k(); } }
class B<T extends Send> { constructor() {} }
function f<Y>(b: B<H<Y>>): void { }
export function main(): void {}