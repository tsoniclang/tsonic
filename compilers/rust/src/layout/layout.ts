import { ready, type ReadyTasks } from "@program/targets/control/ready";
import { Cleanup, type Requirement } from "@core/storage/layout";
import type { Selection } from "@program/targets/selection/selection";
import type { DeliveryKey, InstanceId } from "@core/storage/key";
import { TypeContents } from "@program/types/type-contents";
import { Boxes, needsClone, placesOf } from "./box.js";
import type { Mark } from "../tree/attribute.js";
import { type FieldName, FieldNames, type StructNames, nativeOwner } from "./class.js";
import { type List, rowAt, rowCount } from "@platform/list";
import { wholeLoans } from "./whole.js";
import type { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { is, move, type mut, type origins, type borrow, type owned, type uint32 } from "@platform/core";
import { Callers, type Reached } from "@program/targets/callers";
import { sendable, shareable } from "@names/declarations/standard";
import { Environments, functionStorage } from "./environment.js";
import { ArrowForm } from "../tree/type.js";
import { Rounds } from "./rounds.js";
import { Frames } from "@program/targets/control/frames";
import { SharedOwners } from "@program/targets/shared-owners";
import { kindSlice, kindTask, steps, kindInterface, kindCallable, kindShared, kindGuard } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";
import { Rows } from "../tree/rows.js";
import type { RoutineName } from "../tree/routine.js";

export class RoutineNames {
    private positions: Uint32Vector;
    private entries: Rows<RoutineName>;
    constructor(count: uint32) {
        this.positions = zeros(count);
        this.entries = new Rows<RoutineName>();
    }
    add(this: mut<RoutineNames>, id: InstanceId, name: RoutineName): void {
        this.positions.replace(id.position, this.entries.add(name).position + 1);
    }
    at(id: InstanceId): RoutineName {
        return this.entries.row(this.positions.at(id.position) - 1);
    }
}

export class ItemNames {
    readonly structs: StructNames;
    readonly routines: RoutineNames;

    constructor(structs: owned<StructNames>, routines: owned<RoutineNames>) {
        this.structs = move(structs);
        this.routines = move(routines);
    }
}

export class EntryContext {
    readonly test: boolean;
    readonly timers: Uint32Vector;
    readonly iterators: List<uint32>;
    readonly names: ItemNames;
    constructor(
        program: Program,
        test: boolean,
        sites: List<uint32>,
        iterators: owned<List<uint32>>,
        names: owned<ItemNames>,
    ) {
        this.names = move(names);
        this.iterators = move(iterators);
        this.test = test;
        let timers = zeros(rowCount(sites) === 0 ? 0 : program.externals());
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) {
            timers.replace(rowAt(sites, i), 1);
        }
        this.timers = move(timers);
    }
}

// Native Rust fields and buffers destroy themselves. The shared graph adds
// hooks, their owning aggregates, hidden owners and recursive groups.
export class Layout {
    readonly whole: PairIndex;
    application: boolean;
    private readonly clones: Uint32Vector;
    bitwise(type: TypeId): boolean {
        return this.clones.at(type.position) === 0;
    }

    carriesLoan(type: TypeId): boolean {
        return this.selection.contents.containsLoan(type);
    }

    private readonly local: Uint32Vector;
    independent(type: TypeId): boolean {
        return this.local.at(type.position) === 0;
    }

    private readonly slices: Uint32Vector;
    sliced(type: TypeId): boolean {
        return this.slices.at(type.position) !== 0;
    }

    fields: FieldNames;
    readonly attributes: List<Mark>;
    readonly boxes: Boxes;
    readonly test: boolean;
    lazyConstants: Uint32Vector;

    ends(type: TypeId): boolean {
        return this.releasing.has(type) && this.selection.index.release(type);
    }

    // Drop borrows the receiver. No part can require a move from it, and
    // no reference may depend on extending a checked loan until unwinding.
    releaseExecutor(type: TypeId): string | null {
        const id = this.selection.driver.executor;
        return id !== null && this.selection.needsExecutorRelease(type) ? this.structs.path(id) : null;
    }

    requirementExecutor(key: Id<Requirement>): boolean {
        return this.selection.driver.executor !== null && this.selection.needsExecutorRequirement(key);
    }

    drops(program: Program, type: TypeId): boolean {
        if (this.releaseExecutor(type) !== null) {
            return false;
        }
        if (!this.ends(type) || this.releasing.throws(type) || this.releasing.group(type) !== null) {
            return false;
        }
        if (program.copies(type) || this.carriesLoan(type) || this.selection.contents.finish(type)) {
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
            if (
                !field.content.owned() ||
                !program.copies(field.type) ||
                !this.bitwise(field.type) ||
                this.releasing.has(field.type)
            ) {
                return false;
            }
        }
        return true;
    }

    private functionPointer(type: TypeId): boolean {
        return this.environments.typed(type) && !this.releasing.has(type);
    }

    fixed(type: TypeId): boolean {
        if (this.functionPointer(type)) {
            return false;
        }
        return (
            this.selection.contents.functions(type) ||
            this.selection.contents.interfaces(type) ||
            this.carriesLoan(type)
        );
    }
    private readonly starts: Reached;
    private readonly registers: Reached | null;

    // An adapter creating a Task must return the runtime startup Result.
    plainArrow(program: Program, type: TypeId): boolean {
        if (this.selection.failures.value(type)) {
            return false;
        }
        return !program.types.kind(program.types.resultType(type)).same(kindTask) || !this.starts.value(type);
    }

    plainMethod(program: Program, key: Id<Requirement>): boolean {
        if (this.selection.failures.requirement(key)) {
            return false;
        }
        return (
            !program.types.kind(program.requirement(key).signature.result).same(kindTask) ||
            !this.starts.requirement(key)
        );
    }

    needsLoop(position: uint32): boolean {
        const registrations: borrow<Reached | null> = this.registers;
        return this.starts.body(position) || (registrations !== null && registrations.body(position));
    }
    readonly selection: borrow<Selection, selection>;
    readonly structs: borrow<StructNames, context>;
    readonly routines: borrow<RoutineNames, context>;
    readonly rounds: Rounds;
    readonly frames: Frames;
    readonly immediate: ReadyTasks;
    readonly owners: SharedOwners;
    environments: Environments;
    arrow(program: Program, type: TypeId): ArrowForm {
        const form = program.callableOnce(type)
            ? "consuming"
            : this.functionPointer(type)
              ? "pointer"
              : this.environments.typed(type)
                ? "stored"
                : "handle";
        let row = new ArrowForm(
            this.plainArrow(program, type),
            form,
            this.environments.bound(type),
            program.threadQualified(type, sendable),
            program.threadQualified(type, shareable),
        );
        row.executor = this.releaseExecutor(type);
        return row;
    }
    readonly releasing: origins<Releasing, selection>;

    constructor(
        program: Program,
        attributes: owned<List<Mark>>,
        context: EntryContext,
        selection: Selection,
        fields: owned<List<FieldName>>,
    ) {
        this.application = false;
        this.structs = context.names.structs;
        this.routines = context.names.routines;
        this.fields = new FieldNames(program.types.count(), move(fields));
        let slices = zeros(program.types.count());
        for (let i: uint32 = 0; i < rowCount(selection.demand); i += 1) {
            const demand = rowAt(selection.demand, i);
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
        const places = placesOf(program, selection.contents);
        this.boxes = new Boxes(places);
        this.clones = needsClone(program, selection, places, this.boxes);
        this.test = context.test;
        this.lazyConstants = zeros(program.constants());
        this.attributes = move(attributes);
        const bodies: borrow<BodyList> = selection.bodies;
        const callers = new Callers(program, selection);
        this.starts = callers.startsTask();
        this.registers = context.timers.count() === 0 ? null : callers.uses(zeros(0), context.timers);
        this.immediate = ready(program, bodies);
        const frames = new Frames(program, bodies);
        this.rounds = new Rounds(program, selection, frames, context.iterators);
        this.frames = move(frames);
        this.owners = new SharedOwners(program, selection);
        const contents: borrow<TypeContents> = selection.contents;
        let local = zeros(program.types.count());
        let native = zeros(program.types.count());
        // Unlock and make a last-owner transition at the exact planned edge,
        // including when the payload has no hook of its own.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const kind = program.types.kind(type);
            // Rustdoc publishes each lifetime and type parameter as a
            // private loan or retained field. Include both through named edges.
            if (
                contents.containsLoan(type) ||
                contents.functions(type) ||
                contents.interfaces(type) ||
                kind.same(kindSlice) ||
                kind.same(kindTask) ||
                steps(kind)
            ) {
                local.replace(i, 1);
            }
            // A copied platform handle has native destruction. It does not
            // acquire the release trait of an owned resource by being external.
            const resource = nativeOwner(program, type);
            const callable = kind.same(kindCallable) && functionStorage(program, selection, type);
            if (
                resource ||
                contents.group(type) !== null ||
                kind.same(kindTask) ||
                steps(kind) ||
                kind.same(kindInterface) ||
                callable ||
                kind.same(kindShared) ||
                kind.same(kindGuard)
            ) {
                native.replace(i, 1);
            }
        }
        contents.named().spread(local);
        this.local = move(local);
        this.releasing = new Releasing(program, selection, native);
        this.environments = new Environments(program, selection, this.releasing);
        this.selection = selection;
        this.whole = wholeLoans(program, selection);
    }

    // The result stays in the task until claimed or released on close.
    releasePolicy(output: TypeId): uint32 {
        return this.releasing.throws(output) ? 2 : this.releasing.has(output) ? 1 : 0;
    }
}
