import type { Families } from "./definitions.js";
import { Cleanup, type Requirement } from "@core/storage/layout";
import type { Selection, UnionSupply } from "@program/targets/control/select";
import type { ClosureId, DeliveryKey, InstanceId, InstanceKey } from "@core/storage/key";
import { FieldPart, optionalPayload, TypeContents } from "@program/types/type-contents";
import { pointer, smallValue } from "./loan.js";
import type { Facts } from "@program/targets/selection/facts";
import { Host, type Signature, type Storage } from "@program/targets/control/bodies";
import type { Boxes } from "./box.js";
import type { Mark } from "../tree/attribute.js";
import { type FieldName, FieldNames, type StructNames, nativeOwner } from "./class.js";
import { type List, rowAt, rowCount } from "@platform/list";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { PairIndex } from "@base/identity/pair-index";
import {
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "@platform/core";
import { sendable, shareable } from "@names/declarations/standard";
import { Environments, functionStorage } from "./environment.js";
import { ArrowForm } from "../tree/type.js";
import {
    kindAsyncSequence,
    kindCallable,
    kindInterface,
    kindNominal,
    kindArray,
    kindList,
    kindSlice,
    kindSequence,
    kindTask,
    kindUnion,
    steps,
} from "@types/domains/domains";
import {
    type PassingMode,
    type TypeId,
    type TypeRow,
    Variable,
    ownedPassing,
    readPassing,
} from "@types/rows/type-rows";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { Rows } from "../tree/rows.js";
import type { RoutineName } from "../tree/routine.js";
import { absence } from "./union.js";

export class RoutineNames {
    private positions: Uint32Vector;
    private entries: Rows<RoutineName>;
    private homes: Uint32Vector;
    private closures: Rows<string>;
    constructor(count: uint32, closures: uint32) {
        this.homes = zeros(closures);
        this.closures = new Rows<string>();
        this.positions = zeros(count);
        this.entries = new Rows<RoutineName>();
    }
    place(this: mut<RoutineNames>, id: ClosureId, path: string): void {
        this.homes.replace(id.position, this.closures.add(path).position + 1);
    }
    closure(id: ClosureId): string {
        return this.closures.row(this.homes.at(id.position) - 1);
    }
    alias(this: mut<RoutineNames>, id: InstanceId, first: InstanceId): void {
        const slot = this.positions.at(first.position);
        this.positions.replace(id.position, slot);
    }

    add(this: mut<RoutineNames>, id: InstanceId, name: RoutineName): void {
        this.positions.replace(id.position, this.entries.add(name).position + 1);
    }
    at(id: InstanceId): RoutineName {
        return this.entries.row(this.positions.at(id.position) - 1);
    }
}

export class ConstantNames {
    private positions: Uint32Vector;
    private names: Rows<string>;
    private paths: Rows<string>;

    constructor(count: uint32) {
        this.positions = zeros(count);
        this.names = new Rows<string>();
        this.paths = new Rows<string>();
    }

    add(this: mut<ConstantNames>, index: uint32, name: string, path: string): void {
        this.positions.replace(index, this.names.add(name).position + 1);
        this.paths.add(path);
    }

    name(index: uint32): string {
        return this.names.row(this.positions.at(index) - 1);
    }

    path(index: uint32): string {
        return this.paths.row(this.positions.at(index) - 1);
    }
}

export class ItemNames {
    readonly structs: StructNames;
    readonly routines: RoutineNames;
    readonly constants: ConstantNames;

    constructor(structs: owned<StructNames>, routines: owned<RoutineNames>, constants: owned<ConstantNames>) {
        this.structs = move(structs);
        this.routines = move(routines);
        this.constants = move(constants);
    }
}

export class EntryContext {
    readonly families: borrow<Families, families>;
    readonly test: boolean;
    readonly styleNames: boolean;
    readonly names: ItemNames;
    constructor(test: boolean, names: owned<ItemNames>, styleNames: boolean, families: Families) {
        this.families = families;
        this.names = move(names);
        this.test = test;
        this.styleNames = styleNames;
    }
}

// Native Rust fields and buffers destroy themselves. The shared graph adds
// hooks, their owning aggregates, hidden owners and recursive groups.
export class Layout {
    readonly families: borrow<Families, context>;
    bitwise(type: TypeId): boolean {
        return this.families.bitwise(type);
    }

    private inputForms: PairIndex;

    valueBinding(body: uint32, position: uint32): boolean {
        return (this.inputForms.lookup(body, position) ?? 0) === 1;
    }

    referenceBinding(body: uint32, position: uint32): boolean {
        return (this.inputForms.lookup(body, position) ?? 0) === 2;
    }

    inputMode(id: InstanceId, position: uint32): PassingMode | null {
        const number = this.selection.facts.bodies.instance(id);
        if (!this.selection.facts.index.body(number)) {
            return null;
        }
        const signature: borrow<Signature> = this.selection.body(number, new Host()).signature;
        const offset: uint32 = signature.receiver === null ? 0 : 1;
        if (position < offset || position - offset >= rowCount(signature.parameters)) {
            return null;
        }
        const slot = rowAt(signature.parameters, position - offset).position;
        if (this.referenceBinding(number, slot)) {
            return readPassing;
        }
        return this.valueBinding(number, slot) ? ownedPassing : null;
    }

    private planInputs(this: mut<Layout>, program: Program): void {
        const host = new Host();
        const facts: borrow<Facts> = this.selection.facts;
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            const id = new Id<InstanceKey>(i);
            const number = facts.bodies.instance(id);
            if (!facts.index.body(number) || facts.index.entry(id) || facts.indirectCaller(number)) {
                continue;
            }
            const body = this.selection.body(number, host);
            if (body.canSuspend) {
                continue;
            }
            const origins = program.types.binding(body.signature.result.origins);
            const receiver = body.signature.receiver !== null;
            for (let j: uint32 = 0; j < rowCount(body.signature.parameters); j += 1) {
                const ref = rowAt(body.signature.parameters, j);
                const input = body.binding(ref);
                const open = input.declared;
                if (this.families.generic(id)) {
                    if (input.mode.read() && open !== null) {
                        const shape = program.types.at(open).shape;
                        if (is<Variable>(shape) && this.families.binder(program, id, shape) !== null) {
                            this.inputForms.insert(number, ref.position, 2);
                        }
                    }
                    continue;
                }
                if (open !== null && is<Variable>(program.types.at(open).shape)) {
                    continue;
                }
                const storage: borrow<Storage> = input.storage;
                if (
                    !input.mode.read() ||
                    !this.pointer(input.type, input.mode) ||
                    !this.bitwise(input.type) ||
                    !program.implicit(input.type) ||
                    this.carriesLoan(input.type) ||
                    storage.addressRequired ||
                    storage.suspended ||
                    storage.captured ||
                    storage.requiresBacking ||
                    storage.escapes
                ) {
                    continue;
                }
                if (!origins.namesInput(receiver, receiver ? j + 1 : j) && smallValue(program, input.type)) {
                    this.inputForms.insert(number, ref.position, 1);
                }
            }
        }
    }

    carriesLoan(type: TypeId): boolean {
        return this.selection.facts.contents.containsLoan(type);
    }

    private lifetimes: Uint32Vector;

    lifetime(type: TypeId): boolean {
        return this.lifetimes.at(type.position) !== 0;
    }

    lifetimeCount(type: TypeId): uint32 {
        return this.lifetimes.at(type.position);
    }

    // Every type inside of this one, also behind a loan. The type itself only if it contains itself.
    private inside(type: TypeId): IdList<TypeRow> {
        const contents: borrow<TypeContents> = this.selection.facts.contents;
        let known = new PairIndex();
        let result = new IdList<TypeRow>();
        let next = type;
        for (let row: uint32 = 0; row <= result.count(); row += 1) {
            for (let at = contents.first(next); at !== 0; at = contents.next(at)) {
                const edge = contents.edge(at);
                if (!edge.signature && known.insert(edge.type.position, 0, 1) === null) {
                    result.append(edge.type);
                }
            }
            if (row === result.count()) {
                break;
            }
            next = result.at(row);
        }
        return move(result);
    }

    containsItself(type: TypeId): boolean {
        const types = this.inside(type);
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            if (types.at(i).same(type)) {
                return true;
            }
        }
        return false;
    }

    // Rust does not shorten a lifetime behind an exclusive reference. What a native type does with its own is not known.
    private fixes(type: TypeId): boolean {
        const row = this.program.classLayout(type);
        if (row !== null && row.form.external !== null) {
            return this.lifetime(type);
        }
        const contents: borrow<TypeContents> = this.selection.facts.contents;
        for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
            const edge = contents.edge(at);
            const mode = edge.access;
            if (!edge.signature && mode !== null && mode.mutable() && this.lifetime(edge.type)) {
                return true;
            }
        }
        return false;
    }

    fixesLifetimes(type: TypeId): boolean {
        const types = this.inside(type);
        for (let i: uint32 = 0; i < types.count(); i += 1) {
            if (this.fixes(types.at(i))) {
                return true;
            }
        }
        return this.fixes(type);
    }

    private local: Uint32Vector;
    independent(type: TypeId): boolean {
        return this.local.at(type.position) === 0;
    }

    private readonly slices: Uint32Vector;
    sliced(type: TypeId): boolean {
        return this.slices.at(type.position) !== 0;
    }

    fields: FieldNames;
    readonly attributes: List<Mark>;
    readonly boxes: borrow<Boxes, context>;
    readonly test: boolean;
    readonly styleNames: boolean;
    lazyConstants: Uint32Vector;

    ends(type: TypeId): boolean {
        return this.releasing.has(type) && this.selection.facts.index.release(type);
    }

    private caller(type: TypeId): boolean {
        if (this.selection.facts.driver.executor === null || !this.selection.facts.needsExecutorRelease(type)) {
            return false;
        }
        // Task and producer factories already installed their executor.
        const kind = this.program.types.kind(type);
        return !kind.same(kindTask) && !kind.same(kindSequence) && !kind.same(kindAsyncSequence);
    }

    releaseExecutor(type: TypeId): string | null {
        const id = this.selection.facts.driver.executor;
        return id !== null && this.caller(type) ? this.structs.path(id) : null;
    }

    private walks: PairIndex;

    stepGroup(type: TypeId): uint32 | null {
        const group = this.releasing.group(type);
        return group === null ? null : this.walks.lookup(group, this.caller(type) ? 1 : 0);
    }

    requirementExecutor(key: Id<Requirement>): boolean {
        return this.selection.facts.driver.executor !== null && this.selection.facts.needsExecutorRequirement(key);
    }

    // The guard of a mutex and other results with a loan are used up to their native end, also by a match that has moved
    // the value out.
    outlivesArm(type: TypeId): boolean {
        return (
            this.carriesLoan(type) &&
            (this.ends(type) ||
                this.selection.facts.contents.interfaces(type) ||
                this.selection.facts.contents.functions(type))
        );
    }

    wholeInput(id: InstanceId, position: uint32, type: TypeId): boolean {
        if (!this.program.types.kind(type).same(kindUnion) || this.families.generic(id)) {
            return false;
        }
        const number = this.selection.facts.bodies.instance(id);
        return this.wholeUnion(type, this.selection.unions.input(number, position), true);
    }

    wholeResult(id: InstanceId, type: TypeId): boolean {
        if (!this.program.types.kind(type).same(kindUnion) || this.families.generic(id)) {
            return false;
        }
        const number = this.selection.facts.bodies.instance(id);
        return this.wholeUnion(type, this.selection.unions.result(number), false);
    }

    wholeUnion(type: TypeId, supply: UnionSupply | null, temporary: boolean): boolean {
        if (
            supply === null ||
            supply.unknown ||
            supply.lent ||
            supply.narrower ||
            optionalPayload(this.program, type) !== null
        ) {
            return false;
        }
        if (!temporary || supply.escapes) {
            return supply.whole && !supply.copied && !supply.moved;
        }
        // An implicit source copy, for example of text, can still cost a
        // clone in Rust. Only a plain representation needs no second claim.
        if (supply.copied && !this.bitwise(type)) {
            return false;
        }
        if (supply.moved && this.releasing.has(type)) {
            return false;
        }
        return supply.whole || supply.moved || supply.copied;
    }

    private orderedEnds: Uint32Vector;

    nativeEnd(type: TypeId): boolean {
        return this.ends(type) && this.orderedEnds.at(type.position) === 0;
    }

    // An erased environment or interface may require a Step implementation
    // for its payload, even when the concrete owner could descend on its own.
    private erasedOwner(type: TypeId): boolean {
        const program: borrow<Program> = this.program;
        const parents = this.selection.facts.contents.owned();
        for (let at = parents.first(type.position); at !== 0; at = parents.next(at)) {
            const owner = new Id<TypeRow>(parents.target(at));
            const kind = program.types.kind(owner);
            if (kind.same(kindCallable) || kind.same(kindInterface)) {
                return true;
            }
        }
        return false;
    }

    descendingField(type: TypeId): uint32 | null {
        const program: borrow<Program> = this.program;
        const fields = program.fieldsOf(type);
        const group = this.stepGroup(type);
        if (fields === null || group === null || this.erasedOwner(type)) {
            return null;
        }
        let selected: uint32 | null = null;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.content.owned()) {
                return null;
            }
            if (this.bitwise(field.type) && !this.ends(field.type)) {
                continue;
            }
            const child = this.stepGroup(field.type);
            if (child === null || child !== group || selected !== null) {
                return null;
            }
            if (this.erasedOwner(field.type)) {
                return null;
            }
            if (program.types.kind(field.type).same(kindList)) {
                if (!program.types.argument(field.type, 0).same(type)) {
                    return null;
                }
            } else {
                const payload = optionalPayload(program, field.type);
                if (payload === null || !payload.same(type) || !this.boxes.has(type)) {
                    return null;
                }
            }
            selected = i;
        }
        return selected;
    }

    nativeDescent(type: TypeId): boolean {
        if (
            !this.ends(type) ||
            this.releasing.group(type) === null ||
            this.releasing.throws(type) ||
            this.releaseExecutor(type) !== null ||
            this.selection.facts.contents.finish(type) ||
            this.carriesLoan(type)
        ) {
            return false;
        }
        const cleanup = this.program.cleanup(type);
        if (is<Cleanup>(cleanup) && cleanup.hook !== null) {
            return false;
        }
        const position = this.descendingField(type);
        if (position === null) {
            return false;
        }
        const part = this.selection.fieldExtraction(type, position);
        return !part.unknown && !part.taken && !part.ended;
    }

    // A variant contains just one payload. A plain struct preserves the
    // reverse source order only if at most one field has an end to run.
    private fieldDrop(program: Program, type: TypeId): boolean {
        if (this.releasing.group(type) !== null) {
            const kind = program.types.kind(type);
            if (kind.same(kindList)) {
                return this.nativeDescent(program.types.argument(type, 0));
            }
            const member = optionalPayload(program, type);
            return this.nativeDescent(member ?? type);
        }
        if (this.drops(program, type)) {
            return true;
        }
        if (
            this.releaseExecutor(type) !== null ||
            this.releasing.throws(type) ||
            this.selection.facts.contents.finish(type) ||
            this.carriesLoan(type)
        ) {
            return false;
        }
        const kind = program.types.kind(type);
        if (kind.same(kindUnion)) {
            return true;
        }
        if (kind.same(kindArray)) {
            const length = program.types.size(program.types.extent(type));
            if (length !== null && length <= 1) {
                return true;
            }
        }
        if (kind.same(kindList) || kind.same(kindArray)) {
            return this.nativeDescent(program.types.argument(type, 0));
        }
        if (!kind.same(kindNominal) || nativeOwner(program, type)) {
            return false;
        }
        const plan = program.cleanup(type);
        if (is<Cleanup>(plan) && plan.hook !== null) {
            return false;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return false;
        }
        let found = false;
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (field.content.owned() && this.releasing.has(field.type)) {
                if (found) {
                    return false;
                }
                found = true;
            }
        }
        return found;
    }

    // Drop borrows the receiver. No part can require a move from it, and
    // no reference may depend on extending a checked loan until unwinding.
    drops(program: Program, type: TypeId): boolean {
        if (this.releaseExecutor(type) !== null) {
            return false;
        }
        if (!this.ends(type) || this.releasing.throws(type) || this.releasing.group(type) !== null) {
            return false;
        }
        if (program.implicit(type) || this.carriesLoan(type) || this.selection.facts.contents.finish(type)) {
            return false;
        }
        const cleanup = program.cleanup(type);
        if (!is<Cleanup>(cleanup) || cleanup.hook === null) {
            return false;
        }
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return false;
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.content.owned() || this.releasing.has(field.type)) {
                return false;
            }
            if (!program.implicit(field.type) || !this.bitwise(field.type)) {
                const part = this.selection.fieldExtraction(type, i);
                // Replacement without a release is an assignment. Even a
                // refilled take, however, moves out of the Rust receiver.
                if (part.taken || part.unknown) {
                    return false;
                }
            }
        }
        return true;
    }

    plainArrow(program: Program, type: TypeId): boolean {
        return !this.selection.facts.failures.value(type);
    }
    plainMethod(program: Program, key: Id<Requirement>): boolean {
        return !this.selection.facts.failures.requirement(key);
    }
    readonly program: borrow<Program, program>;
    readonly selection: borrow<Selection, selection>;
    readonly structs: borrow<StructNames, context>;
    readonly routines: borrow<RoutineNames, context>;
    readonly constants: borrow<ConstantNames, context>;
    environments: Environments;
    arrow(program: Program, type: TypeId): ArrowForm {
        const form = program.callableOnce(type)
            ? "consuming"
            : functionStorage(program, this.selection, type)
              ? "stored"
              : "pointer";
        let row = new ArrowForm(
            this.plainArrow(program, type),
            form,
            this.selection.facts.outside.gives(type),
            program.threadQualified(type, sendable),
            program.threadQualified(type, shareable),
        );
        row.exclusive = this.environments.changes(type);
        row.borrowed = this.environments.borrows(type);
        row.executor = this.releaseExecutor(type);
        row.mixed = this.environments.mixed(type);
        row.group = this.stepGroup(type);
        row.recursive = row.group !== null;
        return row;
    }
    readonly releasing: origins<Releasing, selection>;
    private partners: Uint32Vector;
    /** The other union with the same enum, with or without `null`. The type itself without one. */
    partner(type: TypeId): TypeId {
        const found = this.partners.at(type.position);
        return found === 0 ? type : new Id<TypeRow>(found - 1);
    }

    constructor(
        program: Program,
        attributes: owned<List<Mark>>,
        context: EntryContext,
        selection: Selection,
        fields: owned<List<FieldName>>,
    ) {
        this.structs = context.names.structs;
        this.routines = context.names.routines;
        this.constants = context.names.constants;
        this.fields = new FieldNames(program.types.count(), move(fields));
        let slices = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const demand = rowAt(selection.facts.demand, i);
            const key = demand.subject;
            if (!is<Id<DeliveryKey>>(key) || demand.reason !== "Delivery") {
                continue;
            }
            const row = program.delivery(key);
            if (program.types.kind(row.concrete).same(kindSlice)) {
                slices.replace(row.seen.position, 1);
            }
        }
        this.slices = move(slices);
        this.families = context.families;
        this.boxes = context.families.boxes;
        this.test = context.test;
        this.styleNames = context.styleNames;
        this.lazyConstants = zeros(program.constants());
        this.attributes = move(attributes);
        const contents: borrow<TypeContents> = selection.facts.contents;
        // Each storage edge has a particular Rust lifetime argument. An
        // independently supplied callback uses the static instantiation at
        // this field, even when its signature also has borrowed suppliers.
        let storage = new Graph(program.types.count());
        let loans = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
                const edge = contents.edge(at);
                if (!edge.owned && !edge.support) {
                    continue;
                }
                const path = edge.path;
                if (edge.owned && is<FieldPart>(path)) {
                    const fields = program.fieldsOf(type);
                    if (fields !== null && selection.independentField(program.at(fields, path.position))) {
                        continue;
                    }
                }
                storage.connect(edge.type.position, i);
                if (edge.support) {
                    loans.replace(i, 1);
                }
            }
        }
        storage.spread(loans);
        let local = zeros(program.types.count());
        let native = zeros(program.types.count());
        let partners = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const present = program.types.withoutAbsence(type);
            if (!present.same(type)) {
                partners.replace(i, present.position + 1);
                partners.replace(present.position, i + 1);
            }
        }
        this.partners = move(partners);
        // Unlock and make a last-owner transition at the exact planned edge,
        // including when the payload has no hook of its own.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const kind = program.types.kind(type);
            // A foreign private loan can be hidden even by a scalar description.
            // Source fields contribute their actual addresses in storedAddresses.
            const row = program.classLayout(type);
            if (kind.same(kindSlice) || (row !== null && row.form.external !== null && loans.at(i) !== 0)) {
                local.replace(i, 1);
            }
            // A copied platform handle has native destruction. It does not
            // acquire the release trait of an owned resource by being external.
            const resource = nativeOwner(program, type);
            const callable = kind.same(kindCallable) && selection.facts.outside.crosses(type);
            // A type parameter can put a copied handle and enclosing records
            // in a group without any corresponding recursive Rust storage.
            const indirect = kind.same(kindList) || kind.same(kindCallable) || this.boxes.has(type);
            if (
                resource ||
                (indirect && contents.group(type) !== null && !selection.facts.environmentFree(type)) ||
                kind.same(kindTask) ||
                steps(kind) ||
                kind.same(kindInterface) ||
                callable
            ) {
                native.replace(i, 1);
            }
        }
        storage.spread(local);
        this.local = move(local);
        this.releasing = new Releasing(program, selection.facts, native);
        this.environments = new Environments(program, selection, loans, storage);
        this.program = program;
        this.selection = selection;
        this.lifetimes = zeros(program.types.count());
        this.walks = new PairIndex();
        this.orderedEnds = zeros(program.types.count());
        this.inputForms = new PairIndex();
        this.storedAddresses(program, storage);
        this.planInputs(program);
        this.planEnds(program);
    }

    private planEnds(this: mut<Layout>, program: Program): void {
        // A shared cycle can contain distinct native Step signatures.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const group = this.releasing.group(type);
            if (group !== null) {
                const context: uint32 = this.caller(type) ? 1 : 0;
                this.walks.insert(group, context, i);
            }
        }
        // A direct descent compares both ends of a recursive edge. All
        // group identities must be installed before those comparisons.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (this.releasing.has(type) && (!this.ends(type) || !this.fieldDrop(program, type))) {
                this.orderedEnds.replace(i, 1);
            }
        }
        this.selection.facts.contents.owned().spread(this.orderedEnds);
    }

    // A read part is a source loan even when its representation is a
    // scalar or function pointer. Only references need Rust lifetimes.
    private storedAddresses(this: mut<Layout>, program: Program, storage: Graph): void {
        const contents: borrow<TypeContents> = this.selection.facts.contents;
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                continue;
            }
            if (program.types.kind(type).same(kindCallable)) {
                if (this.environments.borrows(type)) {
                    this.lifetimes.replace(i, 1);
                }
                continue;
            }
            for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
                const edge = contents.edge(at);
                const mode = edge.access;
                if (!edge.support || mode === null) {
                    continue;
                }
                if (this.pointer(edge.type, mode) || this.viewAddress(edge.type)) {
                    this.lifetimes.replace(i, 1);
                    break;
                }
            }
        }
        storage.spread(this.lifetimes);
        let known = zeros(program.types.count());
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            this.countNames(program, known, new Id<TypeRow>(i));
        }
        // A function or an interface value borrows only what its environment or an implementation does.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            if (this.lifetimes.at(i) !== 0) {
                this.local.replace(i, 1);
            }
        }
    }

    // A struct takes over the names of its fields, so their types come first. A type that contains itself has one name.
    private countNames(this: mut<Layout>, program: Program, known: mut<Uint32Vector>, type: TypeId): void {
        if (known.at(type.position) !== 0) {
            return;
        }
        known.replace(type.position, 1);
        const fields = program.fieldsOf(type);
        if (!this.lifetime(type) || fields === null || !namesFields(program, this, type)) {
            return;
        }
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            this.countNames(program, known, aggregate(program, field.type));
        }
        const count = fieldLifetimes(program, this, type, fields.count).first - 1;
        this.lifetimes.replace(type.position, count === 0 ? 1 : count);
    }

    // The rules of the plain types, for a loan as this program represents it. A slice needs no address of
    // its own, and a callable value without an environment is a function pointer.
    pointer(type: TypeId, mode: PassingMode): boolean {
        if (mode.read()) {
            if (this.sliced(type)) {
                return false;
            }
            if (this.program.types.kind(type).same(kindCallable) && this.arrow(this.program, type).pointer) {
                return false;
            }
        }
        return pointer(this.program, type, mode);
    }

    viewAddress(type: TypeId): boolean {
        if (this.sliced(type)) {
            return true;
        }
        if (!this.program.types.kind(type).same(kindUnion)) {
            return false;
        }
        for (let i: uint32 = 0; i < this.program.types.memberCount(type); i += 1) {
            const part = this.program.types.member(type, i);
            if (!absence(this.program, part) && (this.sliced(part) || this.pointer(part, readPassing))) {
                return true;
            }
        }
        return false;
    }

    // The result stays in the task until claimed or released on close.
    releasePolicy(output: TypeId): uint32 {
        if (this.releaseExecutor(output) !== null) {
            return 3;
        }
        return this.releasing.throws(output) ? 2 : this.releasing.has(output) ? 1 : 0;
    }
}

export class FieldLifetimes implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly first: uint32;
    readonly count: uint32;

    constructor(address: uint32, first: uint32, count: uint32) {
        this.address = address;
        this.first = first;
        this.count = count;
    }
}

export function aggregate(program: Program, type: TypeId): TypeId {
    return optionalPayload(program, type) ?? type;
}

export function insideCount(program: Program, layout: Layout, type: TypeId): uint32 {
    if (!layout.lifetime(type)) {
        return 0;
    }
    const count = layout.lifetimeCount(aggregate(program, type));
    return count === 0 ? 1 : count;
}

export function fieldLifetimes(program: Program, layout: Layout, type: TypeId, position: uint32): FieldLifetimes {
    const fields = program.fieldsOf(type);
    let last: uint32 = 0;
    for (let i: uint32 = 0; fields !== null && i < fields.count; i += 1) {
        const key = program.at(fields, i);
        const field = program.field(key);
        const loan = !field.content.owned() && layout.pointer(field.type, field.content);
        // An enum of references has one name for what it refers to.
        const view = !field.content.owned() && !loan && layout.viewAddress(field.type);
        const address: uint32 = loan || view ? last + 1 : 0;
        const inside: uint32 = layout.selection.independentField(key) ? 0 : insideCount(program, layout, field.type);
        const count: uint32 = view && inside !== 0 ? 1 : inside;
        const start: uint32 = loan ? last + 2 : last + 1;
        const first: uint32 = view ? address : start;
        if (i === position) {
            return new FieldLifetimes(address, first, count);
        }
        last = view ? address : first + count - 1;
    }
    // Behind the last field: how many names there are.
    return new FieldLifetimes(0, last + 1, 0);
}

export function namesFields(program: Program, layout: Layout, type: TypeId): boolean {
    const row = program.classLayout(type);
    return (
        program.fieldsOf(type) !== null &&
        (row === null || row.form.external === null) &&
        program.packed(type) === null &&
        !layout.containsItself(type)
    );
}
