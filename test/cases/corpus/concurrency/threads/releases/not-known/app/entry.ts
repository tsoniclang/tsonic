import { apply } from "native";
function send<T extends Sendable>(t: T): void {}
class A { go(f: () => void): void { apply(f); } }
export function run(): void { send(new A()); }