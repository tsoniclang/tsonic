function step(i: int32): never {
    throw new Error(`step:${i}`);
}

function* items(): Sequence<int32> {
    try {
        for (let i: int32 = 0; i < 1; i = step(i)) {
            try {
                yield 1;
            } finally {
                continue;
            }
        }
    } catch (e) {
        throw new Error(`seen:${e.message}`);
    }
}

export function run(): string {
    try {
        for (const value of items()) {
            if (value === 1) break;
        }
    } catch (e) { return e.message; }
    return "missed the step";
}