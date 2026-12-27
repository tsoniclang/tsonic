function take(c: mut<int32>, d: int32): int32 {
    c = c * 10 + d;
    return d;
}

function inner(c: mut<int32>, pick: boolean): int32 {
    try {
        return pick ? take(c, 2) : take(c, 3);
    } finally {
        take(c, 4);
    }
}

export function f(pick: boolean): int32 {
    let c: int32 = 0;
    const r: int32 = inner(c, pick);
    return c * 10 + r;
}