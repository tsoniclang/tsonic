export declare class Allocation<H, T> {
    constructor(header: H, value: T);
    header(): H;
    value(): T;
    ptrEq(other: Allocation<H, T>): boolean;
    take(): T;
    release(): H;
}
