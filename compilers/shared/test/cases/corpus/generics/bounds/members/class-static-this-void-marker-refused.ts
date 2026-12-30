interface Factory {
    build(this: void): int32;
}

class Maker implements Factory {
    static build(this: void): int32 {
        return 1;
    }
}

export function run(): int32 {
    return 0;
}
