export function run(stop: int32): int32 {
    let result: int32 = 0;
    rows: for (let i: int32 = 1; i < 6; i += 1) {
        for (let j: int32 = 0; j < 3; j += 1) {
            if (i === stop) break rows;
            if (j === 2) continue rows;
            result = result * 10 + i;
            if (i === 2) continue rows;
            if (i === 4) break rows;
        }
    }
    return result;
}