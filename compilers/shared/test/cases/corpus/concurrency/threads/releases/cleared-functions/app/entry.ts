import { free } from "native";
function send<T extends Send>(t: T): void {}
class A { go(l: mut<(() => void)[]>): void { free(); l.clear(); } }
export function run(): void { send(new A()); }