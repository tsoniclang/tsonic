import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
import { free } from "native";
function send<T extends Send>(t: T): void {}
class A { go(l: mut<Affine[]>): void { free(); l.clear(); } }
export function run(): void { send(new A()); }