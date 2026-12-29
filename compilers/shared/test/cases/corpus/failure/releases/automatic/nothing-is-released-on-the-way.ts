function see(x: int32): void {}
function read(): int32 { return 1; }
export function run(w: int32 | null): void {
    let v = w;
    if (v !== null) {
        try { const first = read(); v = null; } catch (e) { see(v); }
    }
}