import { apply, free } from "native";
function send<T extends Sendable>(t: T): void {}
class A { go(): void { const f = () => { free(); }; apply(f); } }
export function run(): void { send(new A()); }