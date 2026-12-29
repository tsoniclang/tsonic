import type { BindingRef } from "@core/bodies/structure";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { End, Ordered, Entry } from "@program/targets/control/cleanup";

/** [lld] Use the specified suffix index. Emit compatible using or one finalizer, nesting only for fallible ends with remaining work. Keep the last escaping failure. */
export function writeOrdered(frame: mut<Frame>, source: Source, entry: Entry, region: Ordered): void {
    design();
}

/** [lld] Emit the selected suffix under the current lexical finalizer. */
export function suffix(frame: mut<Frame>, source: Source, region: Ordered, first: uint32): void {
    design();
}

/** [lld] Resolve the storage named by an ordered end. A module constant has no local home. */
function endRoot(work: End): BindingRef | null {
    design();
}

/** [lld] Use the published activeFrom of an unconditional local end. All other storage visible to the finalizer belongs outside its protected block. Never infer acquisition from a declaration. */
export function prepareScope(frame: mut<Frame>, source: Source, region: Ordered, scope: uint32): uint32 | null {
    design();
}
