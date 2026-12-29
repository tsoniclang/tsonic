function f<T extends { x: int32 }>(a: T): void { const q = { ...a }; }
export function run(): void { f({ x: 1 }); }