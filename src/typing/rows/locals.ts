import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { LocalValue, type ParameterValue } from "../../names/declarations/symbol.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export class Local implements ImplicitlyCopyable {
    readonly site: NodeId;
    // Null for what a pattern takes apart, and for a part that it holds until its names are done.
    readonly name: string | null;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly mutable: boolean;

    constructor(site: NodeId, name: string | null, type: TypeId, content: PassingMode, mutable: boolean) {
        this.site = site;
        this.name = name;
        this.type = type;
        this.content = content;
        this.mutable = mutable;
    }
}

export type LocalId = Id<Local>;

// A name of the outer body in the body of an arrow.
export class Outside implements ImplicitlyCopyable {
    readonly source: LocalId;
    readonly parameter: boolean;

    constructor(source: LocalId, parameter: boolean) {
        this.source = source;
        this.parameter = parameter;
    }
}

// Beside the statements, the declarations hold what is refused, the outer parameters and the outer receiver.
const keyLocal: uint32 = 0;
const keyRefused: uint32 = 1;
const keyParameter: uint32 = 2;
const keyReceiver: uint32 = 3;

// Parameters occupy the initial slots in signature order. In an arrow those that it does not write are the last ones, and
// the names from outside follow.
// All other uses name the declaring statement.
export class Locals {
    private declarations: PairIndex;
    private rows: Arena<Local>;
    private inputs: uint32;
    private receivers: uint32;
    // The last inputs, which an arrow does not write.
    private omitted: uint32;
    private outsides: List<Outside>;
    // The inputs that the body copies into a slot of its own.
    private own: IdList<Local>;
    // For the name of an entry of a map, which is the local of its key, the local of its value.
    private entries: PairIndex;

    constructor() {
        this.declarations = new PairIndex();
        this.rows = new Arena<Local>();
        this.inputs = 0;
        this.receivers = 0;
        this.omitted = 0;
        this.outsides = createList<Outside>();
        this.own = new IdList<Local>();
        this.entries = new PairIndex();
    }

    receiver(this: mut<Locals>, local: Local): void {
        if (this.inputs !== 0) throw new Error("Receiver must precede written parameters");
        this.input(local);
        this.receivers = 1;
    }

    // A module receiver is also the first written input. It does not shift the other parameter indices.
    moduleReceiver(this: mut<Locals>, local: Local): void {
        const id = this.input(local);
        this.declarations.insert(0, keyReceiver, id.position);
    }

    self(): LocalId | null {
        if (this.receivers !== 0) return new Id<Local>(0);
        const outer = this.declarations.lookup(0, keyReceiver);
        return outer === null ? null : new Id<Local>(outer);
    }

    input(this: mut<Locals>, local: Local): LocalId {
        if (this.rows.count() !== this.inputs) throw new Error("Parameter after a local");
        this.inputs += 1;
        return this.rows.add(local);
    }

    // A parameter of an arrow is found by its node.
    parameter(this: mut<Locals>, site: NodeId, local: Local): void {
        const id = this.input(local);
        this.declarations.insert(site.position, keyLocal, id.position);
    }

    omit(this: mut<Locals>, local: Local): void {
        this.input(local);
        this.omitted += 1;
    }

    isOmitted(id: LocalId): boolean { return id.position < this.inputs && id.position >= this.inputs - this.omitted; }

    keep(this: mut<Locals>, id: LocalId): void { this.own.append(id); }
    kept(): borrow<IdList<Local>> { return this.own; }

    // Null stands for the receiver.
    enclose(this: mut<Locals>, value: LocalValue | ParameterValue | null, local: Local, outside: Outside): LocalId {
        if (this.rows.count() !== this.inputs + rowCount(this.outsides)) throw new Error("Outer name after a local");
        const id = this.rows.add(local);
        appendRow(this.outsides, outside);
        if (value === null) this.declarations.insert(0, keyReceiver, id.position);
        else if (is<LocalValue>(value)) this.declarations.insert(value.site.position, keyLocal, id.position);
        else this.declarations.insert(value.slot, keyParameter, id.position);
        return id;
    }

    // The input at this position in the source, behind the receiver.
    written(slot: uint32): LocalId { return new Id<Local>(this.receivers + slot); }

    // The other half of an entry has no name of its own.
    pair(this: mut<Locals>, key: LocalId, value: Local, outside: Outside | null): LocalId {
        const id = this.rows.add(value);
        if (outside !== null) appendRow(this.outsides, outside);
        this.entries.insert(key.position, 0, id.position);
        return id;
    }

    valueOf(key: LocalId): LocalId | null {
        const position = this.entries.lookup(key.position, 0);
        return position === null ? null : new Id<Local>(position);
    }

    outside(id: LocalId): Outside | null {
        if (id.position < this.inputs || id.position - this.inputs >= rowCount(this.outsides)) return null;
        return rowAt(this.outsides, id.position - this.inputs);
    }

    isParameter(id: LocalId): boolean {
        const outer = this.outside(id);
        return outer === null ? id.position < this.inputs : outer.parameter;
    }

    declare(this: mut<Locals>, statement: NodeId, local: Local): LocalId {
        const id = this.rows.add(local);
        if (this.declarations.insert(statement.position, keyLocal, id.position) !== null) {
            throw new Error("Duplicate local identity");
        }
        return id;
    }

    // A local that nobody can use by name.
    hide(this: mut<Locals>, local: Local): LocalId { return this.rows.add(local); }

    refuse(this: mut<Locals>, statement: NodeId): void {
        this.declarations.insert(statement.position, keyRefused, 0);
    }

    // Whether a statement has declared the name or was refused.
    settled(site: NodeId): boolean {
        return this.declarations.lookup(site.position, keyLocal) !== null || this.declarations.lookup(site.position, keyRefused) !== null;
    }

    refused(value: LocalValue | ParameterValue): boolean {
        return is<LocalValue>(value) && this.declarations.lookup(value.site.position, keyRefused) !== null;
    }

    mark(): uint32 { return this.declarations.count(); }

    discardFrom(this: mut<Locals>, count: uint32, mark: uint32): void {
        while (this.declarations.count() > mark) this.declarations.pop();
        while (this.rows.count() > count) this.rows.pop();
        while (this.entries.count() !== 0 && this.entries.leftAt(this.entries.count() - 1) >= count) this.entries.pop();
    }

    resolve(value: LocalValue | ParameterValue): LocalId | null {
        if (is<LocalValue>(value)) {
            const position = this.declarations.lookup(value.site.position, keyLocal);
            return position === null ? null : new Id<Local>(position);
        }
        const outer = this.declarations.lookup(value.slot, keyParameter);
        if (outer !== null) return new Id<Local>(outer);
        const index = value.slot + this.receivers;
        return index < this.inputs ? new Id<Local>(index) : null;
    }

    parameterCount(): uint32 { return this.inputs; }
    // The first input behind the receiver.
    first(): uint32 { return this.receivers; }
    // The names after these belong to the body itself.
    count(): uint32 { return this.rows.count(); }
    at(id: LocalId): borrow<Local, this> { return this.rows.at(id); }
}
