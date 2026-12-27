function tick(c: mut<int32>, d: int32): void {
    c = c * 10 + d;
}

function run(c: mut<int32>, skip: boolean): int32 {
    let r: int32 = 0;
    for (let i: int32 = 0; i < 3; i += 1) {
        try {
            tick(c, i + 1);
            if (i === 1) {
                if (skip) {
                    continue;
                }
                r = 8;
                break;
            }
            r = r + 1;
        } finally {
            tick(c, 9);
        }
    }
    return r;
}

export function f(skip: boolean): int32 {
    let c: int32 = 0;
    const r: int32 = run(c, skip);
    return c * 100 + r;
}