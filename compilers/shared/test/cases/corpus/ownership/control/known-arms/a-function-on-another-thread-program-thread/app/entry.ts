import { tied } from "tied";
class Affine { constructor() {} @drop end(this: mut<Affine>): void { tied(); } }
class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
function send<T extends Send>(t: T): void {}
class A { constructor() {} go(x: owned<Tx | Affine>): void { if (is<Tx>(x)) move(x).end(); } }
export function run(a: A): void { send(a); }