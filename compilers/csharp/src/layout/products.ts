import { kindList } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import { ClassType, Variable, type TypeId } from "@types/rows/type-rows";

export class Product {
    primary: uint32;
    links: Map<uint32, TypeId>;
    readonly owner: uint32;
    stem: string;
    names: string[];
    actuals: string[];
    policies: Set<uint32>;

    constructor(primary: uint32, owner: uint32) {
        this.primary = primary;
        this.links = new Map<uint32, TypeId>();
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

    connect(this: mut<Product>, program: Program, open: TypeId, closed: TypeId): boolean {
        if (!program.types.open(open)) {
            return open.same(closed);
        }
        if (this.slot(program, open) !== null) {
            return true;
        }
        const origin = program.types.at(open).shape;
        const selected = program.types.at(closed).shape;
        if (
            !is<ClassType>(origin) ||
            !is<ClassType>(selected) ||
            !origin.declaration.same(selected.declaration) ||
            program.types.argumentCount(open) !== program.types.argumentCount(closed)
        ) {
            return false;
        }
        const known = this.links.get(open.position);
        if (known !== null) {
            return known.same(closed);
        }
        this.links.set(open.position, closed);
        for (let i: uint32 = 0; i < program.types.argumentCount(open); i += 1) {
            if (!this.connect(program, program.types.argument(open, i), program.types.argument(closed, i))) {
                return false;
            }
        }
        return true;
    }

    applied(program: Program, open: TypeId | null, families: Map<uint32, Product>): string | null {
        if (open === null || !this.links.containsKey(open.position)) {
            return this.parameter(program, open);
        }
        const nested = families[this.links[open.position].position];
        let parts: string[] = [];
        for (let i: uint32 = 0; i < nested.names.len(); i += 1) {
            const name = this.applied(program, program.types.argument(open, i), families);
            if (name === null) {
                return null;
            }
            parts.push(name.isEmpty() ? nested.actuals[i] : name);
        }
        return nested.stem + "<" + parts.join(", ") + ">";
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

// Disjoint method demand is compatible. Only the same declared member
// can have competing selected implementations on a nominal family.
export class Members {
    constructorGroup: uint32;
    methods: Map<uint32, uint32>;

    constructor() {
        this.constructorGroup = 0;
        this.methods = new Map<uint32, uint32>();
    }

    join(this: mut<Members>, next: Members): boolean {
        if (this.constructorGroup !== next.constructorGroup) {
            return false;
        }
        for (const entry of next.methods) {
            const present = this.methods.get(entry.key);
            if (present !== null && present !== entry.value) {
                return false;
            }
        }
        for (const entry of next.methods) {
            this.methods.set(entry.key, entry.value);
        }
        return true;
    }
}
