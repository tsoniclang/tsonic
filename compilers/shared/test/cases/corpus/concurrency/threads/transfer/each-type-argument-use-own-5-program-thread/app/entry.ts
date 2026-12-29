import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {}
function g(a: H): void { return; send(a); }
export function main(): void {}