export declare function local(): int32;
function send<T extends Sendable>(t: T): void {}
class A { constructor() {} m(): void { const h: () => int32 = local; const n = h(); } }
export function f(own: A): void { send(own); }