function send<T extends Sendable>(t: T): void {}
class A { constructor() {} m(k: () => void): void { one(k); } }
function one(k: () => void): never { while (true) { try { k(); } catch (e) { } } }
export function f(own: A): void { send(own); }