function go<T extends ImplicitlyCopyable>(v: mut<T | null>, t: T): void { if (v === null) return; v = t; }
export function f(): void {}