export declare function apply(f: (n: int32) => int32, n: int32): int32;
export declare function cancel(f: owned<() => void>): void;
export declare function log(n: int32): void;
export declare function submit(f: owned<() => void>): void;
