function fromReturn(n: int32): int32 {
    try {
        if (n > 0) return n + 10;
        throw new Error("a");
    } finally {
        return n + 1;
    }
}
function fromJump(): int32 {
    while (true) {
        try { break; } finally { return 7; }
    }
}
export function run(n: int32): int32 { return fromReturn(n) + fromJump(); }