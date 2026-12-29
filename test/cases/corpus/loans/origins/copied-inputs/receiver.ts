class C implements Copy { x: int32; constructor() { this.x = 1; } f(this: C, b: mut<C>): int32 { b.x = 2; return this.x; } }
export function g(): int32 { let c = new C(); return c.f(c); }