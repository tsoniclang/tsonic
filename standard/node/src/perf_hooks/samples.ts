export declare class NativeUsage {
    active(): float64;
    idle(): float64;
}

export declare function sampleUsage(): NativeUsage;

export declare class NativeDelay implements ImplicitlyCopyable {
    constructor(resolution: uint32);
    enable(): boolean;
    disable(): boolean;
    reset(): void;
    min(): float64;
    max(): float64;
    mean(): float64;
    stddev(): float64;
    percentile(percentile: float64): float64;
}
