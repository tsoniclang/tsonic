declare class IntervalHandle implements ImplicitlyCopyable {}

export declare function timeoutWait(milliseconds: uint32, ref: boolean): Task<void>;
export declare function immediateWait(ref: boolean): Task<void>;
export declare function startInterval(delay: uint32, ref: boolean): IntervalHandle;
export declare function intervalWait(handle: IntervalHandle): Task<void>;
export declare function clearInterval(handle: IntervalHandle): void;
