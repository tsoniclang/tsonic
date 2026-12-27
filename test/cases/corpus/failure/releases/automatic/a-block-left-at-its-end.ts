class Box { work: Task<void> | null; constructor() { this.work = null; } }
function see(x: int32): void {}
export function run(box: owned<Box>, w: int32 | null): void {
    let v = w;
    if (v !== null) {
        try { const mine = move(box); v = null; } catch (e) { see(v); }
    }
}