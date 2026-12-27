type P = { x: int32, y: int32 };
export function run(): int32 { const p = { x: 1, y: 2 }; const q: P | null = { ...p, x: 3 }; return q === null ? 0 : q.x * 10 + q.y; }