import type { ClassLayout } from "@core/storage/layout";
import type { DeliveryKey } from "@core/storage/key";
import type { IdList } from "@base/identity/list";
import { TypeContents } from "@program/types/type-contents";
import { Boxes, needsClone, placesOf } from "./box.js";
import type { Mark } from "../tree/attribute.js";
import type { FieldName } from "./class.js";
import { type List, rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { move, type borrow, type owned, type uint32 } from "@platform/core";
import { Callers, type Reached } from "@program/targets/callers";
import { Frames } from "@program/targets/frames";
import { SharedOwners } from "@program/targets/shared-owners";
import { kindSlice, kindTask, steps, kindInterface, kindCallable, kindShared, kindGuard } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { Releasing } from "@program/targets/releasing";

export class EntryContext {
    readonly test: boolean;
    readonly timers: Uint32Vector;
    constructor(program: Program, test: boolean, sites: List<uint32>) {
        this.test = test;
        let timers = zeros(rowCount(sites) === 0 ? 0 : program.rows.externals.count());
        for (let i: uint32 = 0; i < rowCount(sites); i += 1) timers.replace(rowAt(sites, i), 1);
        this.timers = move(timers);
    }
}

// Native Rust fields and buffers destroy themselves. The shared graph adds
// hooks, their owning aggregates, hidden owners and recursive groups.
export class Layout {
    private readonly clones: Uint32Vector;
    bitwise(type: TypeId): boolean { return this.clones.at(type.position) === 0; }

    private readonly loans: Uint32Vector;
    carriesLoan(type: TypeId): boolean { return this.loans.at(type.position) !== 0; }

    private readonly local: Uint32Vector;
    independent(type: TypeId): boolean { return this.local.at(type.position) === 0; }

    private readonly slices: Uint32Vector;
    sliced(type: TypeId): boolean { return this.slices.at(type.position) !== 0; }

    readonly fields: List<FieldName>;
    readonly attributes: List<Mark>;
    readonly boxes: Boxes;
    readonly test: boolean;
    unsafeCalls: Uint32Vector;
    lazyConstants: Uint32Vector;

    fixed(type: TypeId): boolean {
        return this.contents.functions(type) || this.contents.interfaces(type) || this.carriesLoan(type);
    }
    private readonly starts: Reached;
    private readonly registers: Reached | null;
    needsLoop(position: uint32): boolean {
        const registrations: borrow<Reached | null> = this.registers;
        return this.starts.body(position) || (registrations !== null && registrations.body(position));
    }
    readonly bodies: BodyList;
    readonly frames: Frames;
    readonly owners: SharedOwners;
    readonly releasing: Releasing;
    readonly contents: TypeContents;

    constructor(program: Program, attributes: owned<List<Mark>>, context: EntryContext, deliveries: IdList<DeliveryKey>, fields: owned<List<FieldName>>) {
        this.fields = move(fields);
        let slices = zeros(program.types.count());
        for (let i: uint32 = 0; i < deliveries.count(); i += 1) {
            const row = program.rows.deliveries.at(deliveries.at(i));
            if (program.types.kind(row.concrete).same(kindSlice)) slices.replace(row.seen.position, 1);
        }
        this.slices = move(slices);
        const places = placesOf(program);
        this.boxes = new Boxes(places);
        this.clones = needsClone(program, places, this.boxes);
        this.test = context.test;
        this.lazyConstants = zeros(program.rows.moduleConstants.count());
        this.unsafeCalls = zeros(program.rows.externals.count());
        this.attributes = move(attributes);
        const bodies = new BodyList(program);
        const callers = new Callers(program, bodies);
        this.starts = callers.startsTask();
        this.registers = context.timers.count() === 0 ? null : callers.uses(zeros(0), context.timers);
        this.frames = new Frames(program, bodies);
        this.owners = new SharedOwners(program, bodies);
        const contents = new TypeContents(program);
        let local = zeros(program.types.count());
        let loans = zeros(program.types.count());
        let native = zeros(program.types.count());
        // Unlock and make a last-owner transition at the exact planned edge,
        // including when the payload has no hook of its own.
        for (let i: uint32 = 0; i < program.types.count(); i += 1) {
            const type = new Id<TypeRow>(i);
            const kind = program.types.kind(type);
            if (contents.reads(type) || contents.changes(type)) loans.replace(i, 1);
            // A native lifetime bound needs a proof even for an erased
            // pointer. An external type can supply its own explicit marker.
            const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
            if (loans.at(i) !== 0 || contents.functions(type) || contents.interfaces(type) ||
                (row !== null && row.form.external !== null) || kind.same(kindSlice) ||
                kind.same(kindTask) || steps(kind)) local.replace(i, 1);
            if (contents.group(type) !== null || kind.same(kindTask) || steps(kind) || kind.same(kindInterface) || kind.same(kindCallable) || kind.same(kindShared) || kind.same(kindGuard)) native.replace(i, 1);
        }
        contents.named().spread(local);
        this.contents = move(contents);
        this.local = move(local);
        this.loans = move(loans);
        this.releasing = new Releasing(program, bodies, native);
        this.bodies = move(bodies);
    }

    // The result stays in the task until claimed or released on close.
    releasePolicy(output: TypeId): uint32 {
        return this.releasing.throws(output) ? 2 : this.releasing.has(output) ? 1 : 0;
    }
}
