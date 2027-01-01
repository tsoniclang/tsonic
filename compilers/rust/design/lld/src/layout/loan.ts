/** [lld]
 * Owns: Choose the form under the checked access and support.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type PassingMode, type TypeId } from "@types/rows/type-rows";
import type { ResultMode } from "@types/rows/origins";
import type { UnionSupply } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";

/** [lld] Only stable, exact whole storage can supply a lasting address for a tagged value. */
export function wholeRead(supply: UnionSupply | null): boolean {
    design();
}

/** [lld] The way a callable value hands over its result. */
export function resultPassing(access: ResultMode): PassingMode {
    design();
}

export function pointer(program: Program, type: TypeId, mode: PassingMode): boolean {
    design();
}

/** [lld] Whether a read union or sliced interface contains a native pointer in any selected alternative. */
export function viewAddress(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] Bound the native footprint of an aggregate made of Rust scalars, fixed arrays and ordinary value fields. Include padding, reject unknown or custom representations and stop above sixteen bytes. The caller establishes bitwise copyability and absence of stored loans. */
export function smallValue(program: Program, type: TypeId): boolean {
    design();
}
