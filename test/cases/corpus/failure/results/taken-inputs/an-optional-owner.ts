class Pair {
    owner: Task<void> | null;
    value: int32;
    constructor(owner: owned<Task<void> | null>, value: int32) { this.owner = move(owner); this.value = value; }
}
function fail(): int32 { throw new Error("error"); }
export function run(): int32 {
    try { const pair = new Pair(null, fail()); return pair.value; } catch { return 1; }
}