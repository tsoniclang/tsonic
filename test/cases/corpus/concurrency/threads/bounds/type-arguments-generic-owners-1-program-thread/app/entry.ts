import { tied } from "tied";
class H<X> { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {}
function g<X>(h: H<X>): void { send(h); }
export function main(): void {}