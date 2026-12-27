function set<T>(x: mut<T>): void {}
export function f(): void { let v: int32 | null = 3; if (v === null) return; set(v); }