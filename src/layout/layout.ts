import type { NativeCalls } from "./raising.js";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Call } from "@core/operations/call";
import type { Slot } from "@core/storage/slot";
import { frameBody, Frames } from "@program/targets/control/frames";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type origins, type owned, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/selection/selection";
import type { DemandIndex } from "@program/rows/demand";
import type { BodyList } from "@program/rows/body-list";
import { Callers, type Reached } from "@program/targets/callers";
import type { Program } from "@program/rows/program";
import { DeliveryPart, type TypeContents } from "@program/types/type-contents";
import { kindSequence } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { Steps } from "./step.js";
import { Threads } from "./thread.js";
import { Views } from "./view.js";

// Mojo must name origins in field types, even when an address carries no
// loan itself. Task[T] and AsyncSequence[T] spell T. A synchronous sequence
// is a generated nominal struct with only an address.
class Parameters {
    readonly reads: Uint32Vector;
    readonly changes: Uint32Vector;

    constructor(program: Program, contents: TypeContents) {
        const count = program.types.count();
        let reads = zeros(count);
        let changes = zeros(count);
        let fields = new Graph(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (contents.reads(type) || contents.functions(type) || contents.interfaces(type)) reads.replace(position, 1);
            if (contents.changes(type)) changes.replace(position, 1);
            for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
                const edge = contents.edge(cursor);
                const delivered = is<DeliveryPart>(edge.path) && !program.types.kind(type).same(kindSequence);
                if (edge.owned || edge.support || delivered) fields.connect(edge.type.position, position);
            }
        }
        fields.spread(reads);
        fields.spread(changes);
        this.reads = move(reads);
        this.changes = move(changes);
    }
}

function returned(program: Program, bodies: BodyList, body: uint32): TypeId {
    if (body < bodies.instances) return program.instance(new Id<InstanceKey>(body)).signature.result;
    return program.closure(new Id<ClosureKey>(body - bodies.instances)).signature.result;
}

// A contained frame is a typed field. Carry the origins of that field
// through its enclosing frames, including the origin of the delivered value.
class FrameOrigins {
    readonly reads: Uint32Vector;
    readonly changes: Uint32Vector;

    constructor(program: Program, bodies: BodyList, fields: Parameters, frames: Frames) {
        let parents = new Graph(bodies.count);
        let reads = zeros(bodies.count);
        let changes = zeros(bodies.count);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const form = bodies.form(program, body);
            if (!form.waits && !form.yields) continue;
            const code = bodies.code(program, body);
            const inner = program.types.argument(returned(program, bodies, body), 0);
            if (code.body.captures.count !== 0 || fields.reads.at(inner.position) !== 0) reads.replace(body, 1);
            if (code.body.captures.count !== 0 || fields.changes.at(inner.position) !== 0) changes.replace(body, 1);
            for (let i: uint32 = 0; i < code.body.slotCount(); i += 1) {
                const slot = code.body.slot(new Id<Slot>(i));
                if (fields.reads.at(slot.type.position) !== 0 || (!slot.content.owned() && !slot.content.mutable())) reads.replace(body, 1);
                if (fields.changes.at(slot.type.position) !== 0 || (!slot.content.owned() && slot.content.mutable())) changes.replace(body, 1);
            }
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                if (!frames.inside(body, id)) continue;
                const op = code.body.row(id).operation;
                if (!is<Call>(op)) continue;
                const child = frameBody(program, bodies, op);
                if (child !== null) parents.connect(child, body);
            }
        }
        parents.spread(reads);
        parents.spread(changes);
        this.reads = move(reads);
        this.changes = move(changes);
    }
}

// How a program is represented in Mojo. It is computed once, before any body is emitted.
export class Layout {
    readonly demand: borrow<DemandIndex, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly contents: borrow<TypeContents, selection>;
    readonly outside: borrow<Outside, selection>;
    private readonly parameters: Parameters;
    readonly frames: Frames;
    private readonly originsOfFrames: FrameOrigins;
    readonly boxes: Boxes;
    readonly places: Graph;
    readonly environments: Environments;
    readonly releasing: origins<Releasing, selection>;
    readonly steps: Steps;
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;
    readonly threads: Threads;
    private readonly tasks: Reached;
    private readonly kept: Reached;

    readonly native: NativeCalls;

    constructor(program: Program, selection: Selection, externals: owned<NativeCalls>) {
        const bodies: borrow<BodyList> = selection.bodies;
        let environments = new Environments(program, bodies);
        const places = placesOf(program.types.count(), selection.contents);
        this.demand = selection.index;
        this.contents = selection.contents;
        this.outside = selection.outside;
        const parameters = new Parameters(program, this.contents);
        const frames = new Frames(program, bodies);
        this.originsOfFrames = new FrameOrigins(program, bodies, parameters, frames);
        this.frames = move(frames);
        this.parameters = move(parameters);
        const boxes = new Boxes(places);
        const bits = new Bits(program, selection, places, boxes);
        this.boxes = move(boxes);
        const releasing = new Releasing(program, selection, environments);
        environments.planned(program, bodies, releasing.owners);
        this.loans = new Loans(program, selection, places);
        this.places = move(places);
        this.views = new Views(program, selection);
        this.threads = new Threads(program, selection);
        const callers = new Callers(program, selection);
        const tasks = callers.startsTask();
        const kept = callers.uses(bits.kept(), externals.looped);
        this.native = move(externals);
        this.bits = move(bits);
        this.steps = new Steps(program, releasing, selection.index, tasks, kept);
        this.releasing = move(releasing);
        this.tasks = move(tasks);
        this.kept = move(kept);
        this.environments = move(environments);
        this.bodies = selection.bodies;
    }

    frameReads(body: uint32): boolean { return this.originsOfFrames.reads.at(body) !== 0; }
    frameChanges(body: uint32): boolean { return this.originsOfFrames.changes.at(body) !== 0; }
    reads(type: TypeId): boolean { return this.parameters.reads.at(type.position) !== 0; }
    changes(type: TypeId): boolean { return this.parameters.changes.at(type.position) !== 0; }

    // Neither copying the words nor ending the union calls an operation for these values.
    bitsOnly(type: TypeId): boolean { return this.bits.whole(type) && !this.releasing.has(type); }

    // What a call of the body gives.
    result(program: Program, body: uint32): TypeId {
        return returned(program, this.bodies, body);
    }

    // Whether a body has the loop of its thread as an input: it can start a task, calls code that it does not know, or reads a
    // constant that the loop keeps.
    looped(body: uint32): boolean { return this.tasks.body(body) || this.kept.body(body); }
    // The same for a call of a value of this function type, and of a function that an interface asks for.
    valueLooped(type: TypeId): boolean { return this.tasks.value(type) || this.kept.value(type); }
    requirementLooped(program: Program, type: TypeId, position: uint32): boolean {
        const id = program.requirementAt(type, position);
        return this.tasks.requirement(id) || this.kept.requirement(id);
    }
    releaseLooped(type: TypeId): boolean { return this.tasks.release(type) || this.kept.release(type); }
}
