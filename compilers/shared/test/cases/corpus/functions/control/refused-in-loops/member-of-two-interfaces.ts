interface A { pick(x: int32): void; }
interface B { pick(x: string): void; }
export function run<T extends A & B>(t: T): void { while (true) { t.pick(true); } }