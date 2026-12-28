type Numeric = int8 | int16 | int32 | int64 | uint8 | uint16 | uint32 | uint64 | float16 | bfloat16 | float32 | float64;

export declare class Packed<T extends Numeric, N extends comptime<uint32>> implements Plain, ImplicitlyCopyable {}

export declare function pack<T extends Numeric, N extends comptime<uint32>>(values: T[N]): Packed<T, N>;
export declare function lanes<T extends Numeric, N extends comptime<uint32>>(value: Packed<T, N>): T[N];

export declare function load<T extends Numeric, N extends comptime<uint32>>(
    values: Slice<T>, start: uint32
): T[N];

export declare function store<T extends Numeric, N extends comptime<uint32>>(
    value: Packed<T, N>, values: mut<Slice<T>>, start: uint32
): void;

export declare function gather<T extends Numeric, N extends comptime<uint32>>(
    values: Slice<T>, positions: uint32[N]
): T[N];
