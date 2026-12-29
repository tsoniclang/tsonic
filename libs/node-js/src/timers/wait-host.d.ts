export declare class IntervalHandle {
    private constructor();
    private readonly identity: never;
}
export declare function timeoutWait(delay: number, ref: boolean): Promise<void>;
export declare function immediateWait(ref: boolean): Promise<void>;
export declare function startInterval(delay: number, ref: boolean): IntervalHandle;
export declare function intervalWait(handle: IntervalHandle): Promise<void>;
export declare function clearInterval(handle: IntervalHandle): void;
