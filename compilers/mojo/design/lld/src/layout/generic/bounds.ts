/** [lld] The traits of each parameter in the head of a struct, function or arrow. They come from the declared range and from the needs of the written body, never from the applications. */
import { design } from "../../../design.js";
import type { List } from "@platform/list";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Members } from "@program/targets/needs/members";
import type { Requirements } from "@program/targets/needs/carry";
import type { TypeId } from "@types/rows/type-rows";
import type { Intrinsic } from "../../tree/intrinsic.js";
import type { Contracts } from "./contracts.js";

/** [lld] A bound of the language or the runtime, or the number of a trait in Contracts. */
export class Bound {
    readonly trait: uint32 | null;
    readonly native: Intrinsic | null;
    constructor(trait: uint32 | null, native: Intrinsic | null) {
        design();
    }
}

/** [lld]
 * Movable for every type parameter. Number if the declaration admits only numbers. The trait of an interface if each type
 * of its range answers as an own struct. The member type trait for a type function. A number parameter has its own type instead.
 * A bound that an inner struct or a called function asks of its argument is asked here as well, because Mojo checks the body alone.
 * Copyable and Deinitable are never asked: copyany and end serve every type.
 */
export function boundsOf(
    program: Program,
    requirements: Requirements,
    members: Members,
    contracts: Contracts,
    parameter: TypeId,
): List<Bound> {
    design();
}
