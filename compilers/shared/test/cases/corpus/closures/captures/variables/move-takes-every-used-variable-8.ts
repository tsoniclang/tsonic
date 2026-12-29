class T { v: int32; constructor(v: int32) { this.v = v; } @finish end(this: owned<T>): void { } }
function f(): void { const t = new T(1); const k = move((): void => { const s: borrow<T> = t; }); }
export function main(): void {}