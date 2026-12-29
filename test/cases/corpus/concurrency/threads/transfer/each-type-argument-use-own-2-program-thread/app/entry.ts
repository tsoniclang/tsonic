import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T, u: T): void {}
function g(a: H, b: H): void { send(a, b); }
export function main(): void {}