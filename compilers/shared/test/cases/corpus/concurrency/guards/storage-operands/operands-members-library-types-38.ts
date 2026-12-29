function send<T extends Send>(t: T): void {}
class A<T extends Clone> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(): void { const u = this.t.clone(); } }
function f<U extends Send & Clone>(a: A<U>): void { send(a); }
export function main(): void {}