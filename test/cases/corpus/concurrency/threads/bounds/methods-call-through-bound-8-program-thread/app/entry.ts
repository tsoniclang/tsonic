import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {}
function f(a: H, b: H): void { send(a); send(b); }
export function main(): void {}