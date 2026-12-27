interface A { a(): void; }
interface B { b(): void; }
export function f<T extends A | B>(x: T): void {}