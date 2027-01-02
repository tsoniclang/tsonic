import type { UnionSupply } from "@program/targets/publication/select";
/** [lld] Seed storage facts from the selected definition bits. Do not reinterpret other demand subjects as definitions. Propagate through the existing place graph. */
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld]
 * Owns: Native pointer, view and independent scalar representation.
 * Excludes: Inferring loan escape from native use.
 */

import { design } from "../../design.js";
import type { Graph } from "@base/order/graph";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Native structs carry the modes of their declared loan fields, including private fields. */
export class NativeOrigins implements ImplicitlyCopyable {
    readonly reads: boolean;
    readonly changes: boolean;
    constructor(program: Program, type: TypeId) {
        design();
    }
}

class LoanForm implements ImplicitlyCopyable {
    readonly label: string;
    readonly whole: boolean;

    constructor(label: string, whole: boolean) {
        this.label = label;
        this.whole = whole;
    }

    same(other: LoanForm): boolean {
        design();
    }
}

export type { LoanForm };

export const loanValue = new LoanForm("value", true);
export const loanView = new LoanForm("view", true);
export const loanMaybe = new LoanForm("maybe", true);
export const loanUnion = new LoanForm("union", true);
export const loanWide = new LoanForm("wide", true);
export const loanPointer = new LoanForm("pointer", false);

/** [lld] Forbid a scalar snapshot when the selected storage escapes or requires an address, or when change is true. */
export function loanForm(program: Program, type: TypeId, change: boolean): LoanForm {
    design();
}

export class Loans {
    constructor(program: Program, definitions: Uint32Vector, places: Graph) {
        design();
    }

    cell(type: TypeId): boolean {
        design();
    }
    keeps(type: TypeId): boolean {
        design();
    }
}

/** [lld] The selected supply must guarantee a whole union. An optional delivered as a type argument needs its stored owner and a read of the parameter itself as the result. A constructed optional keeps the loan of its arm. A narrower, lent or unknown supply still requires the view. */
export function wholeLoan(
    program: Program,
    type: TypeId,
    supply: UnionSupply | null,
    parameterResult: boolean,
): boolean {
    design();
}
