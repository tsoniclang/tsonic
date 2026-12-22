import type { ConstantId } from "../core/constant.js";
import type { Origin } from "../core/origin.js";
import type { Span } from "../source/span.js";

// What a body does not say by itself.
export interface Evidence {
    span(origin: Origin): Span;
    // The value of a constant that is a test.
    truth(constant: ConstantId): boolean;
}
