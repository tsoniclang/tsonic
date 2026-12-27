type P = { name: string, age: int32 };
function older(p: P): P { return { ...p, age: p.age + 1 }; }
export function run(): string { const p = older({ name: "Mira", age: 55 }); return `${p.name} ${p.age}`; }