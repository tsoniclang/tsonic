import type { Types } from "@types/formation/formation";
import type { Shapes } from "../model/shape.js";
import type { InstanceId } from "@core/storage/key";
/** [lld] Choose one calling convention from formal rights and the selected loan facts. */
import { design } from "../../../design.js";
import type { Selection } from "@program/targets/publication/select";
import type { BindingRef } from "@core/bodies/structure";
import type { uint32 } from "@platform/core";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";

/** [lld] Use the formal's ABI for dynamic, external and public inputs. Runtime externals, authored native files and their adapters agree on every base and key. */
export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    design();
}

/** [lld] Reserve a trailing key array for an address result. Read the key before the next call. */
export function returnsPlace(program: Program, signature: CallSignature): boolean {
    design();
}

/** [lld] One decision for both sides. A selected private instance with no indirect callers, required address, shared cell or whole input replacement may receive a mutable object directly. Pass scalar and union values directly too when no loan escapes or requires backing. Preserve interior addresses. Callers and formals read the same answer. */
export function direct(shapes: Shapes, selection: Selection, body: SelectedBody, input: BindingRef): boolean {
    design();
}

/** [lld] Map a receiver-inclusive argument position to its selected binding. */
function formalAt(body: SelectedBody, position: uint32): BindingRef {
    design();
}

/** [lld] Read Storage.readOnlyInput only on the named host instance and formal. */
export function readOnlyArgument(selection: Selection, id: InstanceId, position: uint32): boolean {
    design();
}

/** [lld] Map the host input position to its receiver or parameter and ask direct. Ordinary calls and cleanup hooks share this lookup. Preserve the normal ABI outside the selected host set. */
export function directArgument(shapes: Shapes, selection: Selection, id: InstanceId, position: uint32): boolean {
    design();
}

/** [lld] Use one cell for a local requiring a stable address or shared mutable identity. An owned inline cell or word also needs a stable home when its read convention has a key. Reuse an incoming location. Keep storage.requiresBacking through the last loan. */
export function cell(types: Types, binding: Binding): boolean {
    design();
}
