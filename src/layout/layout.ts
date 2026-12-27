import type { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { type borrow, move, type origins, type uint32 } from "@platform/core";
import type { Selection } from "@program/targets/selection/selection";
import type { DemandIndex } from "@program/rows/demand";
import type { BodyList } from "@program/rows/body-list";
import { Callers, type Reached } from "@program/targets/callers";
import type { Program } from "@program/rows/program";
import type { TypeContents } from "@program/types/type-contents";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { Steps } from "./step.js";
import { Threads } from "./thread.js";
import { Views } from "./view.js";

function lending(program: Program, contents: TypeContents): Uint32Vector {
    let marks = zeros(program.types.count());
    for (let position: uint32 = 0; position < marks.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (contents.reads(type) || contents.functions(type) || contents.interfaces(type)) marks.replace(position, 1);
    }
    contents.named().spread(marks);
    return move(marks);
}

// How a program is represented in Mojo. It is computed once, before any body is emitted.
export class Layout {
    readonly demand: borrow<DemandIndex, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly contents: borrow<TypeContents, selection>;
    // By type: one if its struct has a parameter for loans for reading. That holds also for a type with a loan of something that owns a
    // function or an interface value.
    private readonly read: Uint32Vector;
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

    // `externals` has 1 for each external function whose call gives the loop.
    constructor(program: Program, selection: Selection, externals: Uint32Vector) {
        const bodies: borrow<BodyList> = selection.bodies;
        let environments = new Environments(program, bodies);
        const places = placesOf(program.types.count(), selection.contents);
        this.demand = selection.index;
        this.contents = selection.contents;
        this.read = lending(program, this.contents);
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
        const kept = callers.uses(bits.kept(), externals);
        this.bits = move(bits);
        this.steps = new Steps(program, releasing, tasks, kept);
        this.releasing = move(releasing);
        this.tasks = move(tasks);
        this.kept = move(kept);
        this.environments = move(environments);
        this.bodies = selection.bodies;
    }

    reads(type: TypeId): boolean { return this.read.at(type.position) !== 0; }

    // Neither copying the words nor ending the union calls an operation for these values.
    bitsOnly(type: TypeId): boolean { return this.bits.whole(type) && !this.releasing.has(type); }

    // What a call of the body gives.
    result(program: Program, body: uint32): TypeId {
        const first = this.bodies.instances;
        if (body < first) return program.instance(new Id<InstanceKey>(body)).signature.result;
        return program.closure(new Id<ClosureKey>(body - first)).signature.result;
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
