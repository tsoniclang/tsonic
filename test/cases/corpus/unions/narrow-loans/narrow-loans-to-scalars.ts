class Other {}
type V = int64 | float64 | Other;
function show(x: V): boolean { return is<int64>(x); }
function pick(x: V): boolean { if (is<int64 | float64>(x)) return show(x); return false; }
function number(x: int32 | null): int32 { return x ?? 99; }
function small(x: int32 | Other | null): int32 { if (!is<Other>(x)) return number(x); return -1; }
function wide(x: int32 | boolean | Other | (() => void)): int32 { if (is<int32 | boolean>(x)) return scalar(x); return -1; }
function scalar(x: int32 | boolean): int32 { return is<int32>(x) ? x : 0; }
export function run(): boolean {
    return pick(int64(11)) && !pick(1.25) && !pick(new Other()) && small(null) === 99
        && small(3) === 3 && small(new Other()) === -1 && wide(7) === 7 && wide(false) === 0;
}