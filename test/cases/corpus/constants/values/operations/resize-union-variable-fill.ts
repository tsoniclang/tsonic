function work(): int32 {
    let items: (int32 | null)[] = [];
    let v: int32 | null = 7;
    items.resize(2, v);
    v = null;
    const a = items[0];
    const b = items[1];
    return int32(items.count) * 100 + (a ?? 0) * 10 + (b ?? 0);
}
const answer: int32 = work();
export function run(): int32 { return answer; }
export function direct(): int32 { return work(); }