import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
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
        let own = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
            const row = program.rows.classes.at(new Id<ClassLayout>(i));
            if (row.form.reference) own.replace(row.type.position, 1);
        }
        this.releasing = new Releasing(program, new BodyList(program), own);
        this.done = new Set<uint32>();
        this.active = new Set<uint32>();
        this.structs = [];
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        const scalar = plainType(program.types.kind(type));
        if (scalar !== null) return scalar;
        if (!ownStruct(program, type)) return null;
        const indirect = program.rows.shared(type);
        const cleanup = program.rows.cleanup(type);
        if (cleanup !== null && cleanup.hook !== null) return null;
        if (!indirect && this.releasing.has(type)) return null;
        let name = new Type(`T${type.position}`);
        name.indirect = indirect;
        if (this.done.has(type.position)) return name;
        if (this.active.has(type.position)) return null;
        this.active.add(type.position);
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = fieldAt(program, type, i);
            const part = this.select(program, field.type);
            if (!field.content.owned() || part === null || part.indirect || part.keyword === "Fault") return null;
        }
        this.active.remove(type.position);
        this.done.add(type.position);
        this.structs.add(type);
        return name;
    }
}
