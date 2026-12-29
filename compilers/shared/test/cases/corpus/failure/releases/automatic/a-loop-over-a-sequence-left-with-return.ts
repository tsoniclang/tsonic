function* one(): Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
function see(x: int32): void {}
export function run(w: int32 | null): void {
    let v = w;
    if (v !== null) {
        try { for (const item of one()) { v = null; return; } } catch (e) { see(v); }
    }
}