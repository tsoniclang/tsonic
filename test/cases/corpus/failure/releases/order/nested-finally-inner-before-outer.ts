function tick(c: mut<int32>, d: int32): void {
    c = c * 10 + d;
}

function inner(c: mut<int32>, early: boolean): int32 {
    try {
        try {
            tick(c, 1);
            if (early) {
                return 2;
            }
            tick(c, 2);
            return 3;
        } finally {
            tick(c, 4);
        }
    } finally {
        tick(c, 5);
    }
}

export function f(early: boolean): int32 {
    let c: int32 = 0;
    const r: int32 = inner(c, early);
    return c * 10 + r;
}