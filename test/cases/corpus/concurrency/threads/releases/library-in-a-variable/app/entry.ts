import { apply, tied } from "native";
function send<T extends Sendable>(t: T): void {}
class A { go(): void { const f = apply; f(() => { tied(); }); } }
export function run(): void { send(new A()); }