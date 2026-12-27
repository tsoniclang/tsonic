const items: int32[] = [3, 5, 7, 9];
const part: int32[] = [...items.slice(1, 3)];
export function run(): int32 { return part.count === 2 ? part[0] * 10 + part[1] : 0; }