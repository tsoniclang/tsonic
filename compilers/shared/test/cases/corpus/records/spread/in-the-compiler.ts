const a = { x: 1, y: 2 };
const b = { ...a, y: 3, z: 4 };
export function run(): int32 { return b.x * 100 + b.y * 10 + b.z; }