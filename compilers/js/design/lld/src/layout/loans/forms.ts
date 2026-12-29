/** [lld] Choose one calling convention from formal rights and the selected loan facts. */
import { design } from "../../../design.js";
import type { uint32 } from "@platform/core";
import type { CallSignature } from "@core/storage/signature";
import type { Program } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import type { Facts } from "@program/targets/selection/facts";

/** [lld] Use the formal's ABI for dynamic, external and public inputs. */
export function takesPlace(program: Program, signature: CallSignature, position: uint32): boolean {
    design();
}

/** [lld] Reserve a trailing key array for an address result. Read the key before the next call. */
export function returnsPlace(program: Program, signature: CallSignature): boolean {
    design();
}

/** [lld] Use direct object passing only with a stable checked receiver and the public or private calling contract. A replaceable input keeps base and key. */
export function direct(facts: Facts, body: SelectedBody, position: uint32): boolean {
    design();
}

/** [lld] Use one cell for a local requiring a stable address or shared mutable identity. Reuse an incoming location. Keep storage.requiresBacking through the last loan. */
export function cell(binding: Binding): boolean {
    design();
}
