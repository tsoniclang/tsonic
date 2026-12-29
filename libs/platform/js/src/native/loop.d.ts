import type { Allocation } from "./allocation.js";

export declare class Executor {
    constructor();
    enter(body: (executor: Executor) => void): void;
    close(): void;
}
export declare class Reservation<H, T> {
    current(): Allocation<H, T> | null;
    release(): void;
    publish(id: Allocation<H, T>, retire: () => void): void;
}
export declare class ProcessReservation<H, T> {
    current(): Allocation<H, T> | null;
    release(): void;
    publish(id: Allocation<H, T>): void;
}
export declare function reserveProcess<H, T>(scope: unknown, key: number): ProcessReservation<H, T>;
export declare function reserveThread<H, T>(scope: unknown, key: number): Reservation<H, T>;
export declare function reserveExecutor<H, T>(scope: unknown, key: number, executor: Executor): Reservation<H, T>;
export declare function endthread(): void;
