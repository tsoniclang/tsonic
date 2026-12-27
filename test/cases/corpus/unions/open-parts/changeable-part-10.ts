interface S { go(this: mut<this>): void; }
function go<T extends S>(v: mut<T | null>): void { if (v === null) return; v.go(); }
export function f(): void {}