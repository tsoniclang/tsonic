class A { f(n: int16): void { } f(n: uint16): void { } }
export function f(a: A): void { a.f(1); }