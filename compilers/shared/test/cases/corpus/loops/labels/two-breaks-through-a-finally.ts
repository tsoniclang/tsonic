export function run(flag: boolean): int32 {
    let value: int32 = 0;
    while (true) {
        try {
            if (flag) { value = 2; break; }
            value = 4; break;
        } finally { value = value * 10 + 7; }
    }
    return value;
}