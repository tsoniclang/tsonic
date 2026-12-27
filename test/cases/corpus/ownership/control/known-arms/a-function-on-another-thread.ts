class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
function send<T extends Sendable>(t: T): void {}
class A { constructor() {} go(x: owned<Tx | (() => void)>): void { if (is<Tx>(x)) move(x).end(); } }
export function run(a: A): void { send(a); }