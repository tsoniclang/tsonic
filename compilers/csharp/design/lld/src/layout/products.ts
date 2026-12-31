import type { Program } from "@program/rows/program";
import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] An inline product application and its CLR declaration. Positions are the nominal declaration's type parameters, never the actual type ids. */
export class Product {
    readonly primary: uint32;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];
    policies: Set<uint32>;
    /** [lld] Preserve the positional binder of a dynamic block field and its selected item policy. */
    slot(program: Program, type: TypeId): uint32 | null {
        design();
    }
    /** [lld] Use one constrained policy per distinct array element binder, ordered after the value binders. */
    parameters(): string {
        design();
    }
    constraints(): string {
        design();
    }
    constructor(primary: uint32, owner: uint32) {
        design();
    }
    /** [lld] Spell the open self only for the same nominal declaration and an exact ordered correspondence of its type parameter slots. */
    parameter(program: Program, open: TypeId | null): string | null {
        design();
    }
}
