type P = { name: string, age: int32 };
export function run(): void { const a = { name: "a", age: 1, id: 2 }; const p: P = { ...a }; }