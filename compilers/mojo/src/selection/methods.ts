import { loanValue } from "../layout/loan.js";
import type { Generics } from "../layout/generic/classes.js";
import type { Routines } from "../layout/generic/routines.js";
import { sourceOrder } from "./modules.js";
import type { RecordUses } from "./constructors.js";
import { Ordinary, type Storage } from "@program/targets/control/bodies";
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
import { type TypeId, type TypeRow, Variable } from "@types/rows/type-rows";
import { ownStruct } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { plainType } from "../layout/shape.js";
import type { OutputStructs } from "./structs.js";
import { Stems, TakenNames } from "./taken.js";

// §36. One receiver binding in the declaring struct for an ordinary
// method. A function requested by another ABI keeps its module binding.

function subject(program: Program, layout: Layout, number: uint32, records: RecordUses): TypeId | null {
    const id = new Id<InstanceKey>(number);
    const instance = program.instance(id);
    const owner = instance.application.owner;
    const body = layout.body(number);
    if (owner === null || !is<Ordinary>(body.form)) {
        return null;
    }
    const receiver = body.signature.receiver;
    if (!instance.signature.receiver || instance.signature.inputs.count === 0 || receiver === null) {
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
    if (!program.site(origin.origin).module.same(instance.module)) {
        return null;
    }
    const input = body.binding(receiver);
    if (!itself(program, layout, owner, input.type)) {
        return null;
    }
    if (layout.ownReads(program, owner) || layout.ownChanges(program, owner)) {
        let mutable = false;
        for (let position: uint32 = 0; position < layout.fields.count(owner); position += 1) {
            const inside = layout.fields.declared(owner, position);
            const content = layout.fields.at(owner, position).content;
            if (layout.reads(inside) || layout.changes(inside)) {
                return null;
            }
            // Nested carriers retain Self's abstract origin at a closed boundary.
            if (content.read()) {
                const form = layout.forms.of(inside, false);
                if (form.whole && !form.same(loanValue)) {
                    return null;
                }
            }
            // Two mutable pointers with the same abstract origin cannot be
            // jointly projected by a native method, even to disjoint places.
            if (content.mutable()) {
                if (mutable) {
                    return null;
                }
                mutable = true;
            }
        }
        if (mutable && records.order(body).writesThrough.at(receiver.position) !== 0) {
            return null;
        }
    }
    if (input.mode.owned()) {
        // Mojo takes an object apart only in a method that ends it.
        if (body.canSuspend) {
            return null;
        }
        const storage: borrow<Storage> = input.storage;
        return storage.partial && !storage.conditional && !storage.sharedCell ? owner : null;
    }
    if (input.mode.read() && (layout.loans.cell(owner) || layout.loans.keeps(owner))) {
        return null;
    }
    if (startsAt(instance.name, 0, "__")) {
        return null;
    }
    return owner;
}

// Whether the receiver is the class with its own parameters. `this: Map<K, U>` is, because U only names V once more.
// `this: Map<string, V>` is not: a method belongs to every application of its struct.
function itself(program: Program, layout: Layout, owner: TypeId, receiver: TypeId): boolean {
    if (!layout.generics.first(receiver).same(layout.generics.first(owner))) {
        return false;
    }
    if (!layout.generics.applied(owner)) {
        return true;
    }
    const count = program.types.argumentCount(receiver);
    for (let i: uint32 = 0; i < count; i += 1) {
        const argument = program.types.argument(receiver, i);
        if (!is<Variable>(program.types.at(argument).shape)) {
            return false;
        }
        for (let j: uint32 = 0; j < i; j += 1) {
            if (program.types.argument(receiver, j).same(argument)) {
                return false;
            }
        }
    }
    return true;
}

function reserveFields(layout: Layout, structs: OutputStructs, names: mut<TakenNames>, type: TypeId): void {
    const count = layout.fields.count(type);
    for (let k: uint32 = 0; k < count; k += 1) {
        names.take(type.position, structs.field(type, layout.fields.at(type, k).name));
    }
}

function needsTransfer(program: Program, layout: Layout, type: TypeId): boolean {
    if (!ownStruct(program, type) || !layout.fields.has(type)) {
        return false;
    }
    const cleanup = program.cleanup(type);
    if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count(type); i += 1) {
        if (layout.fields.at(type, i).content.owned() && !plainType(program, layout.fields.declared(type, i))) {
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
    private readonly generics: borrow<Generics, layout>;
    private readonly routines: borrow<Routines, layout>;

    constructor(program: Program, layout: Layout, structs: OutputStructs, records: RecordUses) {
        this.heads = zeros(program.types.count());
        this.next = zeros(program.instances());
        this.names = createList<string | null>();
        this.transfers = createList<string | null>();
        this.offsets = zeros(program.types.count());
        this.requirements = createList<string>();
        this.generics = layout.generics;
        this.routines = layout.routines;
        const blocked = separate(program, layout);
        let names = new TakenNames();
        let stems = new Stems();
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            appendRow<string | null>(this.names, null);
            const own = layout.selected.facts.index.body(i) && layout.routines.first(i) === i && blocked.at(i) === 0;
            const owner = own ? subject(program, layout, i, records) : null;
            if (owner === null) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const type = layout.generics.first(owner);
            if (!structs.has(type)) {
                continue;
            }
            const module = structs.at(type).module;
            if (module === null || !module.same(program.instance(id).module)) {
                continue;
            }
            const group = type.position;
            if (this.heads.at(group) === 0) {
                reserveEnds(names, group);
                reserveFields(layout, structs, names, type);
            }
            this.next.replace(i, this.heads.at(group));
            this.heads.replace(group, i + 1);
            stems.request(
                group,
                structs.spelling.value(program.instance(id).name),
                structs.spelling.value(layout.selected.facts.names.instance(id)),
                program.instance(id).name,
            );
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
            const taken =
                layout.generics.first(type).same(type) && records.opens(type) && needsTransfer(program, layout, type);
            if (taken && this.heads.at(i) === 0) {
                reserveFields(layout, structs, names, type);
            }
            appendRow<string | null>(this.transfers, taken ? names.free(i, "unpack") : null);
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
        return rowAt(this.transfers, this.generics.first(type).position);
    }
    name(id: InstanceId): string | null {
        return rowAt(this.names, this.routines.first(id.position));
    }
    first(type: TypeId): uint32 {
        return this.heads.at(this.generics.first(type).position);
    }
    after(i: uint32): uint32 {
        return this.next.at(i - 1);
    }
}

// The members that every struct with a planned end or a copy has, and the one that says how deep its parts are.
function reserveEnds(names: mut<TakenNames>, group: uint32): void {
    names.take(group, "release");
    names.take(group, "copy");
    names.take(group, "step");
    names.take(group, "isdeep");
}

// A function that is called from outside, launched on a device or kept as a constant has no receiver in front.
function separate(program: Program, layout: Layout): Uint32Vector {
    let blocked = zeros(program.instances());
    for (let i: uint32 = 0; i < program.values(); i += 1) {
        const value = program.value(new Id<Constant>(i));
        if (is<CallableConstant>(value) && is<Id<InstanceKey>>(value.target)) {
            blocked.replace(layout.routines.first(value.target.position), 1);
        }
    }
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const id = new Id<InstanceKey>(i);
        if (
            layout.selected.facts.index.entry(id) ||
            program.kernels.deviceOnly(i) ||
            layout.selected.facts.kernels.hostInstance(i) !== null
        ) {
            blocked.replace(layout.routines.first(i), 1);
        }
    }
    return move(blocked);
}
