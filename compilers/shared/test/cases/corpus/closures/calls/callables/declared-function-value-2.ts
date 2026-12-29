class T { v: int32; constructor(v: int32) { this.v = v; } @finish end(this: owned<T>): void { } }
function h<T>(n: owned<T>): T { return move(n); }
function f(): void { const j = h; }
export function main(): void {}