import { loanForm, loanValue } from "../layout/loan.js";
import type { Families } from "../layout/definitions.js";
import { sourceOrder } from "./modules.js";
import type { RecordUses } from "./constructors.js";
import { Host, Ordinary, type Storage } from "@program/targets/control/bodies";
import { Cleanup } from "@core/storage/layout";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { type borrow, move, is, type mut, type uint32 } from "@platform/core";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "@platform/list";
import { startsAt } from "@platform/strings";
import { attrCname } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { fieldAt, fieldRun, ownStruct } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { plainType } from "../layout/shape.js";
import type { OutputStructs } from "./structs.js";
import { Stems, TakenNames } from "./taken.js";

// §36. One receiver binding in the declaring struct for an ordinary
// method. A function requested by another ABI keeps its module binding.

function subject(program: Program, layout: Layout, id: InstanceId, structs: OutputStructs): TypeId | null {
    const instance = program.instance(id);
    const owner = instance.application.owner;
    const selected = layout.selected.body(layout.selected.facts.bodies.instance(id), new Host());
    if (owner === null || !is<Ordinary>(selected.form)) {
        return null;
    }
    if (!instance.signature.receiver || instance.signature.inputs.count === 0 || !structs.uses(owner)) {
        return null;
    }
    const origin = program.classLayout(owner);
    if (
        origin === null ||
        origin.form.external !== null ||
        program.attributes.find(instance.origin, attrCname) !== null
    ) {
        return null;
    }
    const module = structs.at(owner).module;
    if (module === null || !module.same(instance.module)) {
        return null;
    }
    const input = program.input(program.at(instance.signature.inputs, 0));
    if (!input.type.same(owner)) {
        return null;
    }
    if (layout.reads(owner) || layout.changes(owner)) {
        const count = fieldRun(program, owner).count;
        let mutable = false;
        for (let position: uint32 = 0; position < count; position += 1) {
            const field = fieldAt(program, owner, position);
            if (layout.reads(field.type) || layout.changes(field.type)) {
                return null;
            }
            // Nested carriers retain Self's abstract origin at a closed boundary.
            if (field.content.read()) {
                const form = loanForm(program, field.type, false);
                if (form.whole && !form.same(loanValue)) {
                    return null;
                }
            }
            // Two mutable pointers with the same abstract origin cannot be
            // jointly projected by a native method, even to disjoint places.
            if (field.content.mutable()) {
                if (mutable) {
                    return null;
                }
                mutable = true;
            }
        }
    }
    if (input.content.owned()) {
        // Mojo takes an object apart only in a method that ends it.
        const object = selected.signature.receiver;
        if (object === null || selected.canSuspend) {
            return null;
        }
        const storage: borrow<Storage> = selected.binding(object).storage;
        return storage.partial && !storage.conditional && !storage.sharedCell ? owner : null;
    }
    if (input.content.read() && (layout.loans.cell(owner) || layout.loans.keeps(owner))) {
        return null;
    }
    if (startsAt(instance.name, 0, "__")) {
        return null;
    }
    return owner;
}

function reserveFields(program: Program, structs: OutputStructs, names: mut<TakenNames>, type: TypeId): void {
    const count = fieldRun(program, type).count;
    for (let k: uint32 = 0; k < count; k += 1) {
        names.take(type.position, structs.field(type, fieldAt(program, type, k).name));
    }
}

function needsTransfer(program: Program, type: TypeId): boolean {
    if (!ownStruct(program, type) || program.fieldsOf(type) === null) {
        return false;
    }
    const cleanup = program.cleanup(type);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
        return false;
    }
    const count = fieldRun(program, type).count;
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = fieldAt(program, type, i);
        if (field.content.owned() && !plainType(program, field.type)) {
            return true;
        }
    }
    return false;
}

export class Methods {
    private heads: Uint32Vector;
    private next: Uint32Vector;
    private names: List<string | null>;
    private transfers: List<string | null>;
    private offsets: Uint32Vector;
    private requirements: List<string>;

    constructor(program: Program, layout: Layout, structs: OutputStructs, records: RecordUses, families: Families) {
        this.heads = zeros(program.types.count());
        this.next = zeros(program.instances());
        this.names = createList<string | null>();
        this.transfers = createList<string | null>();
        this.offsets = zeros(program.types.count());
        this.requirements = createList<string>();
        const blocked = separate(program);
        let names = new TakenNames();
        let stems = new Stems();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const eligible =
                layout.selected.facts.index.body(i) &&
                blocked.at(i) === 0 &&
                !layout.selected.facts.index.entry(id) &&
                !program.kernels.deviceOnly(i) &&
                layout.selected.facts.kernels.hostInstance(i) === null;
            const type = eligible ? subject(program, layout, id, structs) : null;
            const independent = program.instance(id).application.actuals.count !== 0 && families.routine(id);
            if (type === null || independent || !families.member(id, type)) {
                appendRow<string | null>(this.names, null);
                continue;
            }
            const group = type.position;
            if (this.heads.at(group) === 0) {
                names.take(group, "release");
                names.take(group, "copy");
                names.take(group, "Error");
                reserveFields(program, structs, names, type);
            }
            this.next.replace(i, this.heads.at(group));
            this.heads.replace(group, i + 1);
            stems.request(
                group,
                structs.spelling.value(program.instance(id).name),
                structs.spelling.value(layout.selected.facts.names.instance(id)),
                program.instance(id).name,
            );
            appendRow<string | null>(this.names, null);
        }
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            this.inSourceOrder(program, i);
            for (let at = this.heads.at(i); at !== 0; at = this.next.at(at - 1)) {
                const id = new Id<InstanceKey>(at - 1);
                const name = stems.choose(
                    names,
                    i,
                    structs.spelling.value(program.instance(id).name),
                    structs.spelling.value(layout.selected.facts.names.instance(id)),
                    program.instance(id).name,
                );
                exchangeRow<string | null>(this.names, at - 1, name);
            }
            if (structs.uses(type)) {
                const view = program.interfaceLayout(type);
                if (view !== null) {
                    this.offsets.replace(i, rowCount(this.requirements));
                    for (let k: uint32 = 0; k < view.requirements.count; k += 1) {
                        const requirement = program.requirement(program.requirementAt(type, k));
                        appendRow(
                            this.requirements,
                            names.suggested(i, structs.spelling.value(requirement.name), 2, false),
                        );
                    }
                }
            }
            if (records.opens(type) && needsTransfer(program, type)) {
                if (this.heads.at(i) === 0) {
                    reserveFields(program, structs, names, type);
                }
                appendRow<string | null>(this.transfers, names.free(i, "unpack"));
            } else {
                appendRow<string | null>(this.transfers, null);
            }
        }
    }

    private inSourceOrder(this: mut<Methods>, program: Program, group: uint32): void {
        const head = this.heads.at(group);
        if (head === 0 || this.next.at(head - 1) === 0) {
            return;
        }
        let ids = new Uint32Vector(0xffff_ffff);
        let starts = new Uint32Vector(0xffff_ffff);
        for (let at = head; at !== 0; at = this.next.at(at - 1)) {
            const instance = program.instance(new Id<InstanceKey>(at - 1));
            ids.append(at);
            starts.append(program.site(instance.origin).start);
        }
        const order = sourceOrder(starts);
        let previous: uint32 = 0;
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = ids.at(order.at(i));
            if (previous === 0) {
                this.heads.replace(group, id);
            } else {
                this.next.replace(previous - 1, id);
            }
            previous = id;
        }
        this.next.replace(previous - 1, 0);
    }

    requirement(type: TypeId, position: uint32): string {
        return rowAt(this.requirements, this.offsets.at(type.position) + position);
    }

    transfer(type: TypeId): string | null {
        return rowAt(this.transfers, type.position);
    }
    name(id: InstanceId): string | null {
        return rowAt(this.names, id.position);
    }
    first(type: TypeId): uint32 {
        return this.heads.at(type.position);
    }
    after(i: uint32): uint32 {
        return this.next.at(i - 1);
    }
}

export function separate(program: Program): Uint32Vector {
    let blocked = zeros(program.instances());
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const value = program.value(new Id<Constant>(i));
        if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) {
            blocked.replace(value.target.position, 1);
        }
    }
    return move(blocked);
}
