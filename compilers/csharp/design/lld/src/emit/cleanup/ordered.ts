import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Enter, StatementRef } from "@core/bodies/structure";
import type { Ordered, Entry } from "@program/targets/control/cleanup";

/** [lld] Use the specified suffix index. Emit compatible using or one finalizer, nesting only for fallible ends with remaining work. Keep the last escaping failure. */
export function writeOrdered(frame: mut<Frame>, source: Source, entry: Entry, region: Ordered): void {
    design();
}

/** [lld] Emit the selected suffix under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32): void {
    design();
}

/** [lld] The certified interval begins on entry or after this completed statement. Otherwise retain the exact suffix on each departure. */
export function protectedStart(region: Ordered): Enter | StatementRef | null {
    design();
}
