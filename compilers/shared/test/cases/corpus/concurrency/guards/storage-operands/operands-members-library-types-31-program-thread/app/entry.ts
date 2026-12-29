import { tied } from "tied";
function send<T extends Sync>(t: T): void {}
class A { m(k: () => void): void { tied(); k(); } }
function f(a: A): void { send(a); }
export function main(): void {}