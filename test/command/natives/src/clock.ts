export declare function sleep(ms: uint32): Task<void>;
export declare function later(text: string, fails: boolean): Task<string>;
export declare function count(label: string): uint32;
export declare function twice(label: string): Task<uint32>;
export declare function parse(text: string): int32;
export declare function last<T>(values: T[]): borrow<T>;
export declare class Meter {
    constructor(start: uint32);
    add(this: mut<Meter>, step: uint32): void;
    total(): uint32;
    static largest(): uint32;
}
export declare function mark(text: string): void;
export declare function reset(meter: mut<Meter>): void;
export declare function counted(meter: mut<Meter>, label: string): void;
export declare function change(buffer: mut<Slice<uint8>>): void;
