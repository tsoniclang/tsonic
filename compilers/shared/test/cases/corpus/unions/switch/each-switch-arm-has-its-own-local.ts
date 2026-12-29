function read(v: int32 | string): int32 {
    switch (v) {
        case is<int32>: const a = v + 1; return a;
        case is<string>: const a = 2; return a;
    }
}
export function run(flag: boolean): int32 { return flag ? read(3) : read("other"); }