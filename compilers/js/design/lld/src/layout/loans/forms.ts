import type { Shapes } from "../model/shape.js";
import type { InstanceId } from "@core/storage/key";
/** [lld] Choose one calling convention from formal rights and the selected loan facts. */
import { design } from "../../../design.js";
import type { Selection } from "@program/targets/control/select";
import type { BindingRef } from "@core/bodies/structure";
import type { uint32 } from "@platform/core";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";

/** [lld] Use the ordinary formal ABI for dynamic and public inputs and to check whether a provider must accept mutation. */
export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    design();
}

/** [lld] Count a key for a native body only when the declared formal needs one at that boundary. Mutable classes, records, Error and collections pass their object directly. */
export function nativePlace(program: Program, signature: CallSignature, position: uint32): boolean {
    design();
}

/** [lld] Reserve a trailing key array for an address result. Read the key before the next call. */
export function returnsPlace(program: Program, signature: CallSignature): boolean {
    design();
}

/** [lld] Allow a direct mutable record, class, list, array or function object only for a selected private instance with no indirect callers, required address or whole input replacement. Callers and formals read the same answer. */
export function direct(shapes: Shapes, selection: Selection, body: SelectedBody, input: BindingRef): boolean {
    design();
}

/** [lld] Map the host input position to its receiver or parameter and ask direct. Ordinary calls and cleanup hooks share this lookup. Preserve the normal ABI outside the selected host set. */
export function directArgument(shapes: Shapes, selection: Selection, id: InstanceId, position: uint32): boolean {
    design();
}

/** [lld] Use one cell for a local requiring a stable address or shared mutable identity. Reuse an incoming location. Keep storage.requiresBacking through the last loan. */
export function cell(binding: Binding): boolean {
    design();
}
