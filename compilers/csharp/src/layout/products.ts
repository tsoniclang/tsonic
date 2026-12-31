import { kindList } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import { ClassType, Variable, type TypeId } from "@types/rows/type-rows";

export class Product {
    readonly primary: uint32;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];
    policies: Set<uint32>;

    constructor(primary: uint32, owner: uint32) {
        this.primary = primary;
        this.owner = owner;
        this.stem = "";
        this.names = [];
        this.actuals = [];
        this.policies = new Set<uint32>();
    }

    slot(program: Program, type: TypeId): uint32 | null {
        const shape = program.types.at(type).shape;
        if (
            !is<Variable>(shape) ||
            shape.asked ||
            shape.declaration.position !== this.owner ||
            shape.position >= this.names.len()
        ) {
            return null;
        }
        return shape.position;
    }

    parameters(): string {
        let names: string[] = [];
        for (const name of this.names) {
            names.push(name);
        }
        for (const slot of this.policies) {
            names.push(this.names[slot] + "Items");
        }
        return "<" + names.join(", ") + ">";
    }

    constraints(): string {
        let result = "";
        for (const slot of this.policies) {
            const name = this.names[slot];
            result += ` where ${name}Items : struct, Items<${name}>`;
        }
        return result;
    }

    parameter(program: Program, open: TypeId | null): string | null {
        if (open === null || !program.types.open(open)) {
            return "";
        }
        if (program.types.kind(open).same(kindList)) {
            const position = this.slot(program, program.types.argument(open, 0));
            if (position === null || !this.policies.contains(position)) {
                return null;
            }
            const item = this.names[position];
            return `ListBlock<${item}, ${item}Items>`;
        }
        const shape = program.types.at(open).shape;
        if (
            is<ClassType>(shape) &&
            shape.declaration.position === this.owner &&
            program.types.argumentCount(open) === this.names.len()
        ) {
            for (let i: uint32 = 0; i < this.names.len(); i += 1) {
                const slot = this.slot(program, program.types.argument(open, i));
                if (slot === null || slot !== i) {
                    return null;
                }
            }
            return this.stem + this.parameters();
        }
        const index = this.slot(program, open);
        return index === null ? null : this.names[index];
    }
}
