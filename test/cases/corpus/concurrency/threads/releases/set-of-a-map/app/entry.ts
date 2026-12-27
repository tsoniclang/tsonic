import { tied } from "native";
function send<T extends Sendable>(t: T): void {}
class K { @drop close(this: mut<K>): void { tied(); } }
class A { go(m: mut<Map<int32, Shared<K>>>, k: owned<Shared<K>>): void { m.set(1, move(k)); } }
export function run(): void { send(new A()); }