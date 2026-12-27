function choose(v: int16): int32 { return 16; }
function choose(v: int32): int32 { return 32; }
function size(v: int32): int32 { return 1; }
function size(v: int32 | null): int32 { return 2; }
function describe<T>(value: T): string { return "generic"; }
function describe(value: int32): string { return "integer"; }
function display<T>(value: T): string { return describe(value); }
export function explicit(): int32 { return choose(int16(1)); }
export function byDefault(): int32 { return choose(1); }
export function narrow(v: int32 | null): int32 {
    const first = size(v);
    if (v === null) return first;
    return first * 10 + size(v);
}
export function numeric(): string { return display<int32>(42); }
export function text(): string { return display<string>("a"); }