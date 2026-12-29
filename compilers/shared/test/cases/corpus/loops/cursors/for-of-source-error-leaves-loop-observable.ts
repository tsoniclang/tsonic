function source(bad: boolean): int32[] {
    if (bad) throw new Error("source-error");
    return [3, 4];
}
export function run(bad: boolean, n: int32): int32 {
    let sum: int32 = n;
    try {
        for (const item of source(bad)) {
            sum = sum + item;
        }
    } catch (error) {
        if (error.message === "source-error") return 100 + n;
        return -1;
    }
    return sum;
}
