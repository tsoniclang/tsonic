function go<T extends Copy>(v: mut<T | null>): void { if (v === null) return; const w: mut<T> = v; }
export function f(): void {}