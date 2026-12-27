function send<T extends Sendable>(t: T): void {}
class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } m(): void { drop2(this.t); } }
function drop2<T>(t: T): void {}
function f(a: A<int32>): void { send(a); }
export function main(): void {}