class Count {
    value: int32;
    constructor(n: int32) {
        let sum: int32;
        for (sum = 0; sum < n; sum += 1) {
            if (sum < 2) continue;
            break;
        }
        this.value = sum;
    }
}
export function run(n: int32): int32 {
    const count = new Count(n);
    return count.value;
}