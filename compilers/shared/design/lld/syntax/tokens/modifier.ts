/** [lld]
 * Data and work: The places of `async` and `*`
 * Excludes: validating the result type
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Span } from "../../source/span.js";

export class FunctionModifier implements ImplicitlyCopyable {
    readonly word: Span | null;
    readonly star: Span | null;

    constructor(word: Span | null, star: Span | null) {
        design();
    }

    waits(): boolean {
        design();
    }
    yields(): boolean {
        design();
    }
}
