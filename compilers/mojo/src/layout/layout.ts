import type { NativeCalls } from "./raising.js";
import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, ExternalKey, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type origins, type owned, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/publication/select";
import { boundReceiver } from "@source/external";
import type { DemandIndex } from "@program/rows/demand";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { DeliveryPart, type TypeContents } from "@program/types/type-contents";
import { kindCallable, kindSequence } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Boxes, placesOf } from "./box.js";
import { Bits } from "./constant.js";
import { Environments } from "./environment.js";
import { Loans } from "./loan.js";
import { Releasing } from "./release.js";
import { releaseMethod, Steps } from "./step.js";
import { Views } from "./view.js";

// Mojo must name the origins of loans in field types. Task[T] and AsyncSequence[T] spell T.
// A synchronous sequence is a generated nominal struct with only an address. The environment
// of a function value is a block of its own, so only the loans in its captures need an origin.
// An interface value can also point to a place of its caller.
class Parameters {
    readonly reads: Uint32Vector;
    readonly changes: Uint32Vector;
    // The loans for change in a value of the type, up to two.
    readonly counts: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const contents: borrow<TypeContents> = selection.facts.contents;
        const count = program.types.count();
        let reads = zeros(count);
        let changes = zeros(count);
        let fields = new Graph(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            if (contents.reads(type) || contents.interfaces(type)) {
                reads.replace(position, 1);
            }
            if (contents.changes(type)) {
                changes.replace(position, 1);
            }
            for (let cursor = contents.first(type); cursor !== 0; cursor = contents.next(cursor)) {
                const edge = contents.edge(cursor);
                const delivered = is<DeliveryPart>(edge.path) && !program.types.kind(type).same(kindSequence);
                if (edge.owned || edge.support || delivered) {
                    fields.connect(edge.type.position, position);
                }
            }
        }
        fields.spread(reads);
        fields.spread(changes);
        this.reads = move(reads);
        this.changes = move(changes);
        this.counts = changeCounts(program, contents);
    }
}

function changeCounts(program: Program, contents: TypeContents): Uint32Vector {
    let counts = zeros(program.types.count());
    let moved = true;
    while (moved) {
        moved = false;
        for (let position: uint32 = 0; position < counts.count(); position += 1) {
            const count = changesInside(program, contents, counts, new Id<TypeRow>(position));
            if (count !== counts.at(position)) {
                counts.replace(position, count);
                moved = true;
            }
        }
    }
    return move(counts);
}

function changesInside(program: Program, contents: TypeContents, counts: Uint32Vector, type: TypeId): uint32 {
    // A function value keeps the loans of its captures in a block of its own.
    const most: uint32 = program.types.kind(type).same(kindCallable) ? 1 : 2;
    let count: uint32 = 0;
    for (let cursor = contents.first(type); cursor !== 0 && count < most; cursor = contents.next(cursor)) {
        const edge = contents.edge(cursor);
        const delivered = is<DeliveryPart>(edge.path) && !program.types.kind(type).same(kindSequence);
        const access = edge.access;
        if (edge.support && access !== null && access.mutable()) {
            count += 1;
        }
        if (edge.owned || edge.support || delivered) {
            count += counts.at(edge.type.position);
        }
    }
    return count < most ? count : most;
}

function returned(program: Program, bodies: BodyList, body: uint32): TypeId {
    if (body < bodies.instances) {
        return program.instance(new Id<InstanceKey>(body)).signature.result;
    }
    return program.closure(new Id<ClosureKey>(body - bodies.instances)).signature.result;
}

// Bits for a function type in the inputs of a foreign function.
const launchedInput: uint32 = 1;
const ownedInput: uint32 = 2;

// The function types that a foreign function invokes on a thread of its own or takes over.
function foreignInputs(program: Program, selection: Selection): Uint32Vector {
    let result = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.externals(); i += 1) {
        const id = new Id<ExternalKey>(i);
        if (!selection.facts.index.external(id)) {
            continue;
        }
        const row = program.external(id);
        for (let j: uint32 = 0; j < row.signature.inputs.count; j += 1) {
            const rule = row.rules.input(j);
            const executor = rule.executor;
            const grant = rule.bound;
            const scoped = grant !== null && grant.same(boundReceiver);
            const input = program.input(program.at(row.signature.inputs, j));
            const type = input.type.position;
            let uses = result.at(type);
            if (executor !== null ? executor.fresh : scoped) {
                uses = uses | launchedInput;
            }
            if (input.content.owned()) {
                uses = uses | ownedInput;
            }
            result.replace(type, uses);
        }
    }
    return move(result);
}

// How a program is represented in Mojo. It is computed once, before any body is emitted.
export class Layout {
    readonly selected: borrow<Selection, selection>;
    readonly demand: borrow<DemandIndex, selection>;
    readonly bodies: borrow<BodyList, selection>;
    readonly contents: borrow<TypeContents, selection>;
    readonly outside: borrow<Outside, selection>;
    private readonly parameters: Parameters;
    readonly boxes: Boxes;
    readonly places: Graph;
    readonly environments: origins<Environments, selection>;
    readonly releasing: origins<Releasing, selection>;
    readonly steps: Steps;
    readonly loans: Loans;
    readonly bits: Bits;
    readonly views: Views;

    readonly native: NativeCalls;
    private readonly foreign: Uint32Vector;

    constructor(
        program: Program,
        selection: Selection,
        externals: owned<NativeCalls>,
        order: Uint32Vector,
        definitions: Uint32Vector,
    ) {
        this.selected = selection;
        const bodies: borrow<BodyList> = selection.facts.bodies;
        let environments = new Environments(selection);
        const places = placesOf(program.types.count(), selection.facts.contents);
        this.demand = selection.facts.index;
        this.contents = selection.facts.contents;
        this.outside = selection.facts.outside;
        const parameters = new Parameters(program, selection);
        const boxes = new Boxes(places);
        const bits = new Bits(program, selection, places, boxes, definitions);
        this.boxes = move(boxes);
        const releasing = new Releasing(program, selection);
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const number = order.at(i);
            if (number >= bodies.instances) {
                const key = new Id<ClosureKey>(number - bodies.instances);
                environments.capture(program, key, parameters.reads, parameters.changes, releasing);
            }
        }
        this.parameters = move(parameters);
        this.loans = new Loans(program, definitions, places);
        this.places = move(places);
        this.views = new Views(program, selection);
        this.native = move(externals);
        this.bits = move(bits);
        this.steps = new Steps(program, releasing, selection);
        this.releasing = move(releasing);
        this.environments = move(environments);
        this.bodies = selection.facts.bodies;
        this.foreign = foreignInputs(program, selection);
    }

    // Whether a thread of its own invokes values of the function type. Its
    // jobs have no caller, but another value of the type can need one.
    launched(type: TypeId): boolean {
        return (this.foreign.at(type.position) & launchedInput) !== 0 && this.valueLooped(type);
    }

    // Whether a foreign function takes over a value of the function type. Its adapter ends the value.
    handed(type: TypeId): boolean {
        return (this.foreign.at(type.position) & ownedInput) !== 0;
    }

    functionObject(type: TypeId): boolean {
        return this.environments.functionObject(type, this.outside);
    }
    reads(type: TypeId): boolean {
        return this.parameters.reads.at(type.position) !== 0;
    }
    changes(type: TypeId): boolean {
        return this.parameters.changes.at(type.position) !== 0;
    }
    // Mojo refuses a call with two places of one origin if the call changes one of them.
    erasesChanges(type: TypeId): boolean {
        return this.parameters.counts.at(type.position) > 1;
    }

    copyable(program: Program, type: TypeId): boolean {
        return program.implicit(type) || this.bits.has(type);
    }

    // Neither copying the words nor ending the union calls an operation for these values.
    bitsOnly(type: TypeId): boolean {
        return this.bits.whole(type) && !this.releasing.has(type);
    }

    // What a call of the body gives.
    result(program: Program, body: uint32): TypeId {
        return returned(program, this.bodies, body);
    }

    looped(body: uint32): boolean {
        return this.selected.facts.needsExecutor(body);
    }
    valueLooped(type: TypeId): boolean {
        return this.selected.facts.needsExecutorValue(type);
    }
    requirementLooped(program: Program, type: TypeId, position: uint32): boolean {
        return this.selected.facts.needsExecutorRequirement(program.requirementAt(type, position));
    }

    standaloneEnd(program: Program, type: TypeId): boolean {
        return (
            !this.releaseLooped(type) &&
            this.steps.at(type) === null &&
            releaseMethod(program, this.releasing, this.demand, type)
        );
    }

    releaseLooped(type: TypeId): boolean {
        return this.selected.facts.needsExecutorRelease(type);
    }
}
