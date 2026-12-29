import { invalidRange, type ImplicitlyCopyable, type int32, type uint32 } from "../platform/core.js";
import type { ModuleKey } from "./project.js";
import { fits } from "../base/order/range.js";

export class Span implements ImplicitlyCopyable {
    private readonly source: ModuleKey;
    private readonly begin: uint32;
    private readonly limit: uint32;

    constructor(key: ModuleKey, start: uint32, end: uint32) {
        if (start > end) {
            invalidRange("Invalid source span");
        }
        this.source = key;
        this.begin = start;
        this.limit = end;
    }

    key(): ModuleKey {
        return this.source;
    }

    start(): uint32 {
        return this.begin;
    }

    end(): uint32 {
        return this.limit;
    }

    within(length: uint32): boolean {
        return fits(this.begin, this.limit - this.begin, length);
    }
}

export function compareSpans(first: Span, second: Span): int32 {
    const order = first.key().compare(second.key());
    if (order !== 0) {
        return order;
    }
    if (first.start() !== second.start()) {
        return first.start() < second.start() ? -1 : 1;
    }
    if (first.end() === second.end()) {
        return 0;
    }
    return first.end() < second.end() ? -1 : 1;
}
