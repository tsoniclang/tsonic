export declare function now(): float64;
export declare function report(name: string, value: float64): void;
export declare function handDot(a: Slice<float32>, b: Slice<float32>, checked: boolean): float32;
export declare function handAdd(a: Slice<float32>, b: Slice<float32>, z: mut<Slice<float32>>, checked: boolean): void;
export declare function handLanes(a: Slice<int16>, output: mut<Slice<int16>>, operation: uint32): void;
