export declare function opaque(): void;
export declare function signal(): void;
export declare function inspect(failure: Error): void;
export declare function forward(failure: owned<Error>): Error;
export declare function inspectMaybe(failure: Error | null): void;
export declare function forwardMaybe(failure: owned<Error | null>): Error | null;
