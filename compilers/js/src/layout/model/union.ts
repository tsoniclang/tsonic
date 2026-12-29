import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { TypeRow, TypeId } from "@types/rows/type-rows";
import type { Program } from "@program/rows/program";
import type { mut, uint32 } from "@platform/core";
import { formNull, type Shapes } from "./shape.js";

// The number that an arm type has in every tagged union of the program. Absence needs none.
export class Tags {
    private numbers: Uint32Vector;
    private last: uint32;

    constructor(program: Program, shapes: Shapes) {
        this.numbers = zeros(program.types.count());
        this.last = 0;
        for (let position: uint32 = 0; position < program.types.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (shapes.closed(type) && shapes.tagged(type)) {
                this.union(program, shapes, type);
            }
        }
    }

    private union(this: mut<Tags>, program: Program, shapes: Shapes, type: TypeId): void {
        for (let position: uint32 = 0; position < program.types.alternativeCount(type); position += 1) {
            const arm = program.types.alternative(type, position);
            if (shapes.form(arm).same(formNull) || this.numbers.at(arm.position) !== 0) {
                continue;
            }
            this.last += 1;
            const tag = this.last;
            this.numbers.replace(arm.position, tag);
        }
    }

    // Zero if the type is not an arm of a tagged union, or is absence.
    at(arm: TypeId): uint32 {
        return this.numbers.at(arm.position);
    }
}
