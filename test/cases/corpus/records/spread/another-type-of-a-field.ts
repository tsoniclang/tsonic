type P = { name: string, age: int32 };
export function run(): void { const a = { name: "a", age: "b" }; const p: P = { ...a }; }