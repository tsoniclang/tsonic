function set<T>(x: mut<T>): void {}
function go<T>(v: mut<T | null>): void { if (v === null) return; set(v); }
export function f(): void {}