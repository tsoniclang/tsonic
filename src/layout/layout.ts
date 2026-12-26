import { kindCallable, kindInterface, kindMap, kindShared, kindMutex } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
import { TypeContents } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import { zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";
import { fieldAt, fieldRun, ownStruct } from "./class.js";
import { tagged } from "./union.js";
import { blockKind, dataRecord, handleType, tableType, retainedVariant, nativeBlock, sequenceType, plainType } from "./shape.js";

// An inline type is installed only after the layouts of all its fields.
export class Layout {
    readonly releasing: Releasing;
    readonly contents: TypeContents;
    readonly test: boolean;
    readonly owners: SharedOwners;
    private done: Set<uint32>;
    private active: Set<uint32>;
    boxes: Set<uint32>;
    containers: Set<uint32>;
    policies: Set<uint32>;
    structs: TypeId[];

    constructor(program: Program, test: boolean) {
        this.test = test;
        let own = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
            const row = program.rows.classes.at(new Id<ClassLayout>(i));
            if (row.form.reference) own.replace(row.type.position, 1);
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            if (nativeBlock(program.types.kind(new Id<TypeRow>(i)))) own.replace(i, 1);
        }
        const bodies = new BodyList(program);
        this.contents = new TypeContents(program);
        this.contents.owned().spread(own);
        this.releasing = new Releasing(program, bodies, own);
        this.owners = new SharedOwners(program, bodies);
        this.done = new Set<uint32>();
        this.active = new Set<uint32>();
        this.boxes = new Set<uint32>();
        this.containers = new Set<uint32>();
        this.policies = new Set<uint32>();
        this.structs = [];
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        const recursive = this.releasing.group(type) !== null;
        if (recursive && this.releasing.throws(type)) return null;
        if (recursive && nativeBlock(program.types.kind(type)) && !program.types.kind(type).same(kindCallable) && !program.types.kind(type).same(kindInterface)) {
            const kind = program.types.kind(type);
            if (!blockKind(kind) && !kind.same(kindMap) && !kind.same(kindShared) && !kind.same(kindMutex)) return null;
            this.containers.add(type.position);
        }
        const scalar = plainType(program.types.kind(type));
        if (scalar !== null) return scalar;
        let handle = handleType(program, type);
        if (handle !== null) {
            if (!this.element(program, handle, program.types.argument(type, 0))) return null;
            handle.cross = handle.handle === "Shared" || handle.handle === "Weak" ?
                this.owners.cross(program.types.argument(type, 0)) : this.owners.reached(type);
            return handle;
        }
        const table = tableType(program, type);
        if (table !== null) {
            if (program.types.kind(type).same(kindMap) && !this.element(program, table, program.types.argument(type, 1))) return null;
            return table;
        }
        const sequence = sequenceType(program, type);
        if (sequence !== null) {
            if (!this.element(program, sequence, program.types.argument(type, 0))) return null;
            return sequence;
        }
        const union = tagged(program, type);
        if (!union && !ownStruct(program, type)) return null;
        const indirect = program.rows.shared(type);
        let name = dataRecord(program, type) ?? new Type(`T${type.position}`);
        name.indirect = indirect;
        name.union = union;
        name.retained = name.retained || retainedVariant(program, type);
        if (this.done.has(type.position)) return name;
        if (this.active.has(type.position)) return recursive ? name : null;
        this.active.add(type.position);
        if (union) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                const arm = program.types.member(type, i);
                if (name.retained && this.releasing.has(arm) && !nativeBlock(program.types.kind(arm)) && dataRecord(program, arm) === null) return null;
                const part = this.select(program, arm);
                if (part === null || part.view || (name.retained && part.indirect) || part.keyword === "Fault") return null;
            }
        } else if (!this.fields(program, type, name.retained)) return null;
        this.active.remove(type.position);
        this.done.add(type.position);
        this.structs.add(type);
        return name;
    }

    private element(this: mut<Layout>, program: Program, container: Type, type: TypeId): boolean {
        if (this.select(program, type) === null) return false;
        const policy = container.policy;
        if (policy === null) return true;
        if (this.releasing.throws(type)) return false;
        this.policies.add(policy);
        return true;
    }

    private fields(this: mut<Layout>, program: Program, type: TypeId, retained: boolean): boolean {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = fieldAt(program, type, i);
            const part = this.select(program, field.type);
            if (part === null || part.keyword === "Fault") return false;
            if (!field.content.owned() || retained) continue;
            const recursive = this.releasing.group(field.type) !== null;
            if (part.storage() && !part.indirect && !part.block && !part.table && !recursive && part.keyword !== "Binding") return false;
        }
        return true;
    }
}
