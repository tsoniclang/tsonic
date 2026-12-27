type H = (next: owned<() => void>) => void;
export declare function get(): H | H;
export declare function record(n: int32): void;
export declare function drain(): int32;