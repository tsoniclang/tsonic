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
    constructor(primary: uint32, owner: uint32) {
        design();
    }
    parameter(program: Program, open: TypeId | null): string | null {
        design();
    }
}
