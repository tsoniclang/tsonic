import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Ordered } from "@program/targets/control/cleanup";
import { design } from "../../../design.js";
import type { Enter, StatementRef } from "@core/bodies/structure";

/** [lld] Emit the selected range [first, limit) under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32, limit: uint32): void {
    design();
}

/** [lld] One certified interval per ordered end, indexed in end order. Return an empty list for dynamic work. */
export function protectedStarts(region: Ordered): (Enter | StatementRef)[] {
    design();
}
