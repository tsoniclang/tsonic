import { tied } from "tied";
import { apply } from "native";
function send<T extends Send>(t: T): void {}
class A { go(f: () => void): void { tied(); apply(f); } }
export function run(): void { send(new A()); }