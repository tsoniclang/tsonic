class B { m: int32; constructor(m: int32) { this.m = m; } }
function set(x: mut<int32 | string>): void {}
function go(v: mut<int32 | string | B>): void { if (is<B>(v)) return; set(v); }
export function f(): void {}