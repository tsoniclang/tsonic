import { free } from "native";
function send<T extends Sendable>(t: T): void {}
class K { @drop close(this: mut<K>): void { free(); } }
class A { go(l: mut<K[]>): void { l.clear(); } }
export function run(): void { send(new A()); }