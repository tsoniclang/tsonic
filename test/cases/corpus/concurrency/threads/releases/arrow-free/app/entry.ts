import { apply, free } from "native";
function send<T extends Sendable>(t: T): void {}
class A { go(): void { apply(() => { free(); }); } }
export function run(): void { send(new A()); }