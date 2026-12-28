export function run(): int32 { let one: borrow<int32>; { const items: int32[] = [1, 2]; const seen: borrow<Slice<int32>> = items.slice(0); one = seen[0]; } return one; }
