/** [lld]
 * Data and work: Module key and half-open interval in units of the platform, comparison
 * Excludes: line lookup
 */

import { design } from "../design.js";
import { type ImplicitlyCopyable, type int32, type uint32 } from "../platform/core.js";
import type { ModuleKey } from "./project.js";

export class Span implements ImplicitlyCopyable {
    constructor(key: ModuleKey, start: uint32, end: uint32) {
        design();
    }

    key(): ModuleKey {
        design();
    }

    start(): uint32 {
        design();
    }

    end(): uint32 {
        design();
    }

    within(length: uint32): boolean {
        design();
    }
}

export function compareSpans(first: Span, second: Span): int32 {
    design();
}
