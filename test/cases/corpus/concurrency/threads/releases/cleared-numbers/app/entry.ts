import { free } from "native";
function send<T extends Sendable>(t: T): void {}
class A { go(l: mut<int32[]>): void { free(); l.clear(); } }
export function run(): void { send(new A()); }