function has<T, U>(x: T | U): boolean { return is<T>(x); }
export function run(): int32 {
    if (!has<int32, int32>(12)) return 1;
    if (has<boolean, int32>(12)) return 2;
    if (!has<boolean | int32, string>(true)) return 3;
    if (has<boolean | int32, string>("other")) return 4;
    return 42;
}