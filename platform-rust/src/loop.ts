import { Sendable, Shareable } from "lang:capabilities";

export declare function slot<T>(create: owned<() => T>): Shared<T>;
export declare function idle(): int64;
export declare function processSlot<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
