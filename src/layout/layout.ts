import { zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";
import { fieldAt, fieldRun, ownStruct } from "./class.js";
import { plainType } from "./shape.js";

// An inline type is installed only after the layouts of all its fields.
export class Layout {
    private readonly releasing: Releasing;
    private done: Set<uint32>;
    private active: Set<uint32>;
    structs: TypeId[];

    constructor(program: Program) {
        this.releasing = new Releasing(program, new BodyList(program), zeros(program.types.count()));
        this.done = new Set<uint32>();
        this.active = new Set<uint32>();
        this.structs = [];
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        const scalar = plainType(program.types.kind(type));
        if (scalar !== null) return scalar;
        if (!ownStruct(program, type) || this.releasing.has(type)) return null;
        const name = new Type(`T${type.position}`);
        if (this.done.has(type.position)) return name;
        if (this.active.has(type.position)) return null;
        this.active.add(type.position);
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = fieldAt(program, type, i);
            if (!field.content.owned() || this.select(program, field.type) === null) return null;
        }
        this.active.remove(type.position);
        this.done.add(type.position);
        this.structs.add(type);
        return name;
    }
}
