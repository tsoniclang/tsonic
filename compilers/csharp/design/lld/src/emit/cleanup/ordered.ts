import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Ordered } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { Enter, ScopeRef, StatementRef } from "@core/bodies/structure";

/** [lld] Emit the selected range [first, limit) under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    design();
}

/** [lld] Whether a failing end of this scope leads to ends that no enclosing finally block writes, such as the end of a value that is on its way out. Then no interval of the scope is protected and each departure writes its own cleanup. */
export function failureEnds(frame: Frame, source: Source, scope: ScopeRef): boolean {
    design();
}

/** [lld] One certified interval per ordered end, indexed in end order. Return an empty list for dynamic work. */
export function protectedStarts(region: Ordered): (Enter | StatementRef)[] {
    design();
}
