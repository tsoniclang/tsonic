function see(x: int32): void {}
export function run(work: owned<Task<void>>, w: int32 | null): void {
    let v = w;
    let rounds: int32 = 0;
    if (v !== null) {
        try { while (rounds < 1) { const mine = move(work); rounds += 1; v = null; continue; } } catch (e) { see(v); }
    }
}