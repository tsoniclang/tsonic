import { tied } from "tied";
class H { constructor() {} run(k: () => void): void { tied(); k(); } }
function send<T extends Send>(t: T): void {} const never1: boolean = false; function g(a: H): void { while (never1) { send(a); } }
export function main(): void {}