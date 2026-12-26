import { separate } from "./size.js";
import { kindNever, kindCallable, kindInterface, kindMap, kindShared, kindWeak, kindMutex } from "@types/domains/domains";
import type { TypeRow } from "@types/rows/type-rows";
import { TypeContents } from "@program/types/type-contents";
import { Id } from "@base/identity/id";
import type { Field, ClassLayout } from "@core/storage/layout";
import { zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import { Releasing } from "@program/targets/releasing";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";
import { fieldAt, fieldRun, inlineCount, ownStruct, platformOwner } from "./class.js";
import { tagged } from "./union.js";
import { wide, clrHandle, handleValue, blockKind, foreignType, taskType, aggregateType, handleType, tableType, nativeBlock, sequenceType, plainType } from "./shape.js";

// An inline type is installed only after the layouts of all its fields.
export class Layout {
    declarations: Map<string, string>;
    nativeModules: Map<uint32, string>;
    readonly releasing: Releasing;
    readonly contents: TypeContents;
    readonly sourceRoot: string;
    readonly test: boolean;
    readonly owners: SharedOwners;
    private done: Map<uint32, Type>;
    private active: Set<uint32>;
    boxes: Set<uint32>;
    containers: Set<uint32>;
    policies: Set<uint32>;
    structs: TypeId[];
    widths: Set<uint32>;

    constructor(program: Program, test: boolean, sourceRoot: string) {
        this.sourceRoot = sourceRoot;
        this.test = test;
        this.declarations = new Map<string, string>();
        this.nativeModules = new Map<uint32, string>();
        let own = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
            const row = program.rows.classes.at(new Id<ClassLayout>(i));
            if (row.form.reference || wide(program, row.type) || clrHandle(program, row.type) || platformOwner(program, row.type)) own.replace(row.type.position, 1);
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (nativeBlock(program.types.kind(type)) || separate(program, type)) own.replace(i, 1);
        }
        const bodies = new BodyList(program);
        this.contents = new TypeContents(program);
        this.contents.owned().spread(own);
        this.releasing = new Releasing(program, bodies, own);
        this.owners = new SharedOwners(program, bodies);
        this.done = new Map<uint32, Type>();
        this.active = new Set<uint32>();
        this.boxes = new Set<uint32>();
        this.containers = new Set<uint32>();
        this.policies = new Set<uint32>();
        this.structs = [];
        this.widths = new Set<uint32>();
    }

    private container(this: mut<Layout>, program: Program, type: TypeId): boolean {
        if (program.types.kind(type).same(kindWeak)) return true;
        const recursive = this.releasing.group(type) !== null;
        if (recursive && nativeBlock(program.types.kind(type)) && !program.types.kind(type).same(kindCallable) && !program.types.kind(type).same(kindInterface)) {
            const kind = program.types.kind(type);
            if (!blockKind(kind) && !kind.same(kindMap) && !kind.same(kindShared) && !kind.same(kindMutex)) return false;
            this.containers.add(type.position);
        }
        return true;
    }

    select(this: mut<Layout>, program: Program, type: TypeId): Type | null {
        const installed = this.done.get(type.position);
        if (installed !== null) return installed;
        if (!this.container(program, type)) return null;
        const recursive = this.releasing.group(type) !== null;
        const scalar = plainType(program.types.kind(type));
        if (scalar !== null) return scalar;
        const task = taskType(program, type);
        if (task !== null) {
            const inside = program.types.argument(type, 0);
            if (!program.types.kind(inside).same(kindNever) && !this.element(program, task, inside)) return null;
            return task;
        }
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
            if (!sequence.inlineStorage.isEmpty) {
                const count = program.types.size(program.types.extent(type));
                if (count === null) return null;
                this.widths.add(count);
            }
            if (!this.element(program, sequence, program.types.argument(type, 0))) return null;
            return sequence;
        }
        if (platformOwner(program, type)) return foreignType();
        const localHandle = handleValue(program, type);
        if (localHandle !== null) return this.local(program, type, localHandle);
        const union = tagged(program, type);
        if (!union && !ownStruct(program, type)) return null;
        const name = aggregateType(program, type);
        if (this.active.has(type.position)) return recursive ? name : null;
        this.active.add(type.position);
        if (union) {
            for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
                const arm = program.types.member(type, i);
                const part = this.select(program, arm);
                if (part === null) return null;
            }
        } else if (!this.fields(program, type)) return null;
        this.active.remove(type.position);
        this.done.set(type.position, name);
        this.structs.add(type);
        return name;
    }

    private local(this: mut<Layout>, program: Program, type: TypeId, handle: Type): Type | null {
        if (handle.keyword === "Managed") return handle;
        const arg = program.types.argument(type, 0);
        if (this.select(program, arg) === null) return null;
        const width = inlineCount(program, type);
        if (width !== null) {
            if (plainType(program.types.kind(arg)) === null) return null;
            if (!wide(program, type)) this.widths.add(width);
        }
        return handle;
    }

    private element(this: mut<Layout>, program: Program, container: Type, type: TypeId): boolean {
        if (!this.active.has(type.position) && this.select(program, type) === null) return false;
        const policy = container.policy;
        if (policy === null) return true;
        this.policies.add(policy);
        return true;
    }

    private fields(this: mut<Layout>, program: Program, type: TypeId): boolean {
        const fields = fieldRun(program, type);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: borrow<Field> = fieldAt(program, type, i);
            // The address cell has fixed size. Its target may mention
            // this same aggregate through a loan and a list header.
            if (!field.content.owned() && this.active.has(field.type.position)) continue;
            const part = this.select(program, field.type);
            if (part === null) return false;
        }
        return true;
    }
}
