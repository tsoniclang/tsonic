import type { Entry } from "@program/rows/boundary";
import { TextIndex } from "@base/text/text-index";
import { findUnits } from "@platform/strings";
import type { FieldName } from "../layout/class.js";
import type { InterfaceLayout, ClassLayout } from "@core/storage/layout";
import { validPath, type Links } from "./links.js";
import { siteOf, Refusal } from "@program/targets/refusal";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { InterfaceBuild } from "@core/operations/build";
import type { ModuleConstantKey, DeliveryKey, InstanceKey, ClosureKey } from "@core/storage/key";
import type { BodyRows } from "@core/bodies/body";
import { BodyList } from "@program/rows/body-list";
import { Operands } from "@program/rows/operands";
import { CallableConstant } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { onlyArm, tagged } from "../layout/union.js";
import { kindInterface, kindCallable, kindShared, kindWeak, kindMutex, kindGuard, kindTask, kindSequence, kindAsyncSequence, kindMap, kindSet, kindArray, kindList, kindSlice } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// Collect types only for emitted routines. A queue permits mutually recursive layouts.
export class OutputStructs {
    types: IdList<TypeRow>;
    deliveries: IdList<DeliveryKey>;
    private known: Uint32Vector;
    private native: List<string>;

    exposed: uint32;
    sequences: IdList<TypeRow>;
    private projecting: boolean;

    constructor(program: Program, reach: Reach, entries: List<Entry> | null) {
        this.exposed = 0;
        this.sequences = new IdList<TypeRow>();
        this.projecting = entries !== null && program.main === null;
        this.native = createList<string>();
        this.deliveries = new IdList<DeliveryKey>();
        let seen = zeros(program.rows.deliveries.count());
        this.types = new IdList<TypeRow>();
        this.known = zeros(program.types.count());
        if (entries !== null && program.main === null) {
            this.seed(program, entries);
            this.expand(program, true);
        }
        this.projecting = false;
        this.exposed = this.types.count();
        const bodies = new BodyList(program);
        let operands = new Operands();
        for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
            const body = reach.bodies.at(i);
            const code = bodies.code(program, body);
            if (body < bodies.instances) this.add(program, program.rows.instances.at(new Id<InstanceKey>(body)).signature.result);
            else this.add(program, program.rows.closures.at(new Id<ClosureKey>(body - bodies.instances)).signature.result);
            const rows: borrow<BodyRows> = code.body.rows;
            for (let j: uint32 = 0; j < rows.slots.count(); j += 1) {
                this.add(program, rows.slots.at(new Id<Slot>(j)).type);
            }
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = rows.operations.at(id).operation;
                if (is<InterfaceBuild>(op) && seen.at(op.delivery.position) === 0) {
                    this.deliveries.append(op.delivery);
                    seen.replace(op.delivery.position, 1);
                    this.add(program, program.rows.deliveries.at(op.delivery).concrete);
                }
                operands.read(rows, op);
                for (let k: uint32 = 0; k < operands.values.count(); k += 1) {
                    const value = program.rows.constants.at(operands.values.at(k));
                    if (is<CallableConstant>(value)) this.add(program, value.type);
                }
            }
        }
        for (let i: uint32 = 0; i < reach.constants.count(); i += 1) {
            if (reach.constants.at(i) !== 0) this.add(program, program.rows.moduleConstants.at(new Id<ModuleConstantKey>(i)).type);
        }
        for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
            const external = program.rows.externals.at(reach.externals.at(i));
            const actuals = external.application.actuals;
            for (let j: uint32 = 0; j < actuals.count; j += 1) this.add(program, program.rows.pool.at(actuals, j));
            const signature = external.signature;
            this.add(program, signature.result);
            for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
                this.add(program, program.rows.inputs.at(program.rows.pool.at(signature.inputs, j)).type);
            }
        }
        this.expand(program, false);
    }

    private seed(this: mut<OutputStructs>, program: Program, entries: List<Entry>): void {
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const signature = program.rows.instances.at(rowAt(entries, i).instance).signature;
            this.add(program, signature.result);
            for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
                this.add(program, program.rows.inputs.at(program.rows.pool.at(signature.inputs, j)).type);
            }
        }
    }

    resolve(this: mut<OutputStructs>, program: Program, classes: Links, fields: List<FieldName>): Refusal | null {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const layout: borrow<ClassLayout | null> = program.rows.classLayout(this.types.at(i));
            const id = layout === null ? null : layout.form.external;
            if (layout === null || id === null) {
                appendRow(this.native, "");
                continue;
            }
            const link = classes.find(id);
            if (link === null || !validPath(link.path)) {
                return new Refusal("RUST_LINK", "Expected exactly one native type path for this class", siteOf(program, layout.origin));
            }
            if (!members(program, layout, id, fields)) {
                return new Refusal("RUST_LINK", "Invalid native field name or repeated mapping", siteOf(program, layout.origin));
            }
            appendRow(this.native, link.path);
        }
        return null;
    }

    path(i: uint32): string { return rowAt(this.native, i); }

    private expand(this: mut<OutputStructs>, program: Program, surface: boolean): void {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const type = this.types.at(i);
            if (program.types.kind(type).same(kindInterface)) {
                this.requirements(program, type);
                continue;
            }
            if (program.types.kind(type).same(kindCallable)) {
                this.add(program, program.types.resultType(type));
                for (let j: uint32 = 0; j < program.types.parameterCount(type); j += 1) {
                    this.add(program, program.types.parameterType(type, j));
                }
                continue;
            }
            if (program.types.kind(type).same(kindMap)) {
                this.add(program, program.types.argument(type, 0));
                this.add(program, program.types.argument(type, 1));
                continue;
            }
            if (tagged(program, type)) {
                for (let m: uint32 = 0; m < program.types.memberCount(type); m += 1) {
                    this.add(program, program.types.member(type, m));
                }
                continue;
            }
            const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
            if (layout !== null && layout.form.external !== null) {
                for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) {
                    this.add(program, program.types.argument(type, j));
                }
                continue;
            }
            if (surface && layout !== null) continue;
            const fields = program.rows.fieldsOf(type);
            if (fields === null) continue;
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                this.add(program, program.rows.fields.at(program.rows.pool.at(fields, j)).type);
            }
        }
    }

    private requirements(this: mut<OutputStructs>, program: Program, type: TypeId): void {
        const layout: borrow<InterfaceLayout | null> = program.rows.interfaceLayout(type);
        if (layout === null) return;
        for (let i: uint32 = 0; i < layout.requirements.count; i += 1) {
            const signature = program.rows.requirements.at(program.rows.requirementAt(type, i)).signature;
            this.add(program, signature.result);
            for (let j: uint32 = 1; j < signature.inputs.count; j += 1) {
                this.add(program, program.rows.inputs.at(program.rows.pool.at(signature.inputs, j)).type);
            }
        }
    }

    private add(this: mut<OutputStructs>, program: Program, type: TypeId): void {
        let id = type;
        for (;;) {
            const arm = onlyArm(program, id);
            if (arm !== null) id = arm;
            else if (program.types.kind(id).same(kindShared) || program.types.kind(id).same(kindWeak)
                || program.types.kind(id).same(kindGuard) || program.types.kind(id).same(kindMutex)) id = program.types.argument(id, 0);
            else if (program.types.kind(id).same(kindSequence) || program.types.kind(id).same(kindAsyncSequence)) {
                if (this.projecting && this.known.at(id.position) === 0) {
                    this.known.replace(id.position, 1);
                    this.sequences.append(id);
                }
                id = program.types.argument(id, 0);
            } else if (program.types.kind(id).same(kindTask) || program.types.kind(id).same(kindSet)) id = program.types.argument(id, 0);
            else if (program.types.kind(id).same(kindList) || program.types.kind(id).same(kindArray) || program.types.kind(id).same(kindSlice)) id = program.types.argument(id, 0);
            else break;
        }
        if (this.known.at(id.position) !== 0) return;
        this.known.replace(id.position, 1);
        if (program.types.kind(id).same(kindInterface) || program.types.kind(id).same(kindCallable) || program.types.kind(id).same(kindMap) || tagged(program, id) || program.rows.fieldsOf(id) !== null || program.rows.classLayout(id) !== null) this.types.append(id);
    }
}

function members(program: Program, layout: ClassLayout, id: string, fields: List<FieldName>): boolean {
    let names = new TextIndex(layout.fields.count);
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const source = program.rows.fields.at(program.rows.pool.at(layout.fields, i)).name;
        let name = source;
        let mapped = false;
        for (let j: uint32 = 0; j < rowCount(fields); j += 1) {
            const field = rowAt(fields, j);
            if (field.owner !== id || field.source !== source) continue;
            if (mapped) return false;
            name = field.native;
            mapped = true;
        }
        const index = names.intern(name);
        if (index === null || index !== i) return false;
        if (!validPath(name) || findUnits(name, ":", 0) !== null || name === "_" ||
            name === "self" || name === "Self" || name === "crate" || name === "super") return false;
    }
    return true;
}
