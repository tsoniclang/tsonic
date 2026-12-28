// Only scalar state can live beyond a call to a module function.
export declare class ConsoleState implements ImplicitlyCopyable {
    constructor();
    depth(): uint32;
    setDepth(value: uint32): void;
    count(label: string): int64 | null;
    setCount(label: string, value: int64): void;
    start(label: string): int64 | null;
    setStart(label: string, value: int64 | null): void;
}

export declare function defaultState(): ConsoleState;
