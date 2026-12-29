export declare class Lock {
    constructor();
    enter(): boolean;
    leave(): void;
}
export declare class WaitSet {
    constructor();
    wait(lock: Lock): boolean;
    notifyOne(): void;
    notifyAll(): void;
}
