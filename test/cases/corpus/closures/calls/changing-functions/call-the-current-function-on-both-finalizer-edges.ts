function read(k: () => int32): int32 { return k(); }
function select(fail: boolean): () => int32 {
    if (fail) throw new Error("before store");
    return () => 9;
}
export function run(fail: boolean): int32 {
    let answer: int32 = 0;
    let current = (): int32 => 3;
    try {
        try { current = select(fail); }
        finally { answer = read(current); }
    } catch (e) { if (e.message !== "before store") return 0; }
    return answer;
}