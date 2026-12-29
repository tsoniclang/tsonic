import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {}
class U<X> { constructor() {} m(h: H): void { send(h); } }
export function main(): void {}