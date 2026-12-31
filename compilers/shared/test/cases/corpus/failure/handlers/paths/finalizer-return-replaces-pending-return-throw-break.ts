function fromReturn(n: int32): int32 {
    try {
        if (n > 0) return n + 10;
        throw new Error("a");
    } finally {
        throw new Error(n > 0 ? "return" : "error");
    }
}
function fromBreak(): int32 {
    while (true) {
        try { break; } finally { throw new Error("break"); }
    }
    return 1;
}
export function run(n: int32): int32 {
    if (n === 7) { return fromBreak(); }
    return fromReturn(n);
}