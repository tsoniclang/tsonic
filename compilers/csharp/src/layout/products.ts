import type { Program } from "@program/rows/program";
import { Variable, type TypeId } from "@types/rows/type-rows";

export class Product {
    readonly primary: uint32;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];

    constructor(primary: uint32, owner: uint32) {
        this.primary = primary;
        this.owner = owner;
        this.stem = "";
        this.names = [];
        this.actuals = [];
    }

    parameter(program: Program, open: TypeId | null): string | null {
        if (open === null || !program.types.open(open)) {
            return "";
        }
        const shape = program.types.at(open).shape;
        if (
            !is<Variable>(shape) ||
            shape.asked ||
            shape.declaration.position !== this.owner ||
            shape.position >= this.names.len()
        ) {
            return null;
        }
        return this.names[shape.position];
    }
}
