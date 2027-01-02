/** [lld] The traits of each parameter in the head of a struct, function or arrow. They follow from its declaration alone, never from the body or the applications. A caller's own parameter has at least the same conditions, so it writes the same traits without a further pass. */
import { design } from "../../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Contracts } from "./contracts.js";

/** [lld] Movable, for every other type parameter. */
export const boundMovable: uint32 = 0;
/** [lld] Number of the runtime, if the declaration admits only numbers. */
export const boundNumber: uint32 = 1;
/** [lld] The trait of an interface. */
export const boundTrait: uint32 = 2;
/** [lld] The trait of the runtime for type functions, with the member type F.Of[T]. */
export const boundFamily: uint32 = 3;

/** [lld] One bound of a parameter. */
export class Bound implements ImplicitlyCopyable {
    readonly form: uint32;
    /** [lld] The number of the trait in Contracts. */
    readonly contract: uint32;
    constructor(form: uint32, contract: uint32) {
        design();
    }
}

/** [lld]
 * Empty for a number parameter, which has its own type instead: N: UInt32.
 * An interface has a trait only if every class that implements it is an own struct. Otherwise its members are functions for all types and the parameter stays Movable.
 * Copyable and Deinitable are never asked: copyany and end serve every type.
 */
export function boundsOf(program: Program, contracts: Contracts, parameter: TypeId): List<Bound> {
    design();
}
