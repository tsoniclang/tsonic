import { Id } from "@base/identity/id";
import { Call } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, ReturnExit } from "@core/operations/control";
import { Edge, wayLeft } from "@core/bodies/edge";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeExit } from "@core/bodies/release";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "@core/storage/slot";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { Outline } from "@program/rows/outline";
import { frameBody } from "@program/targets/control/frames";
import { project, type Projection } from "@program/targets/control/releases";
import { Intrinsic, intrinsicChange, intrinsicRead } from "../../tree/intrinsic.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { contentType, inputForm } from "../types/typing.js";
import { Appends } from "./append.js";
import { Homes } from "./home.js";
import { Levels } from "./level.js";
import { Literals } from "./literal.js";
import type { Mentions } from "./mention.js";
import { Points } from "./point.js";
import type { Source } from "../frame/source.js";
import { Spaces } from "./space.js";
import { Variables } from "./variable.js";

// The slot of the value that a `return` gives, or null.
function resultAt(source: Source, id: OperationId): SlotId | null {
    const operation = source.code.body.row(id).operation;
    if (!is<Leave>(operation)) throw new Error("Expected a leaving operation");
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}

// A result stays addressable when a later cleanup can discard it on failure.
function keepResults(source: mut<Source>, projection: Projection): void {
    for (let position: uint32 = 0; position < source.code.exitCount(); position += 1) {
        const exit = source.code.exit(new Id<ScopeExit>(position));
        const edge = source.code.start(exit.start).site;
        if (!is<Edge>(edge) || !edge.way.same(wayLeft)) continue;
        const first = exit.first;
        if (first === null || !projection.fails(first)) continue;
        const value = resultAt(source, edge.operation);
        if (value !== null) source.hold(value);
    }
}

// A step lends its frame by address. A native closure over a stack cell
// instead sees all its origins and cannot capture a wildcard.
function wildcardCell(source: Source, id: OperationId, call: Call): boolean {
    if (source.suspends() || !(source.holdsInputs(id) || source.layout.frames.inside(source.body, id))) return false;
    const body = frameBody(source.program, source.layout.bodies, call);
    return body !== null && (source.layout.frameReads(body) || source.layout.frameChanges(body));
}

// Check the native type, including the arguments of a container or loan.
function wildcard(link: Link, type: Id<Type>): boolean {
    const row = link.tree.types.at(type);
    const name = row.name;
    if (is<Intrinsic>(name) && (name.name === intrinsicRead.name || name.name === intrinsicChange.name)) return true;
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (wildcard(link, link.tree.types.item(row.inputs, i))) return true;
    }
    return false;
}

function outerLoops(source: mut<Source>, outline: Outline, id: OperationId, first: OperationId | null): void {
    let block = outline.spot(id).block;
    while (block !== 0 && (first === null || !outline.within(block, first))) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        if (is<Loop>(source.code.body.row(owner).operation)) source.requireRequests(owner);
        block = outline.spot(owner).block;
    }
}

// An input belongs to the enclosing routine even if its first use is in
// the visitor. A captured environment is itself a pointer. Frame fields
// are reached through the stable step address instead.
function captures(source: mut<Source>, link: mut<Link>, plan: Plan): void {
    const uses: borrow<Mentions> = plan.variables.mentions;
    for (let i: uint32 = 0; i < uses.count(); i += 1) {
        const slot = uses.slot(i);
        if (plan.homes.field(slot) || source.empty(slot)) continue;
        const row = source.slot(slot);
        const id = plan.levels.at(uses.spot(i));
        if (is<CaptureSlot>(row.role)) {
            if (!source.suspends()) outerLoops(source, plan.outline, id, null);
            continue;
        }
        const input = is<InputSlot>(row.role);
        if (!input && !plan.variables.declared(source, slot)) continue;
        const first = input ? null : plan.levels.at(plan.variables.home(slot));
        const native = input && !source.running && !plan.homes.stored(slot)
            ? inputForm(link, row.type, row.content).type : contentType(link, row.type, row.content);
        if (wildcard(link, native)) outerLoops(source, plan.outline, id, first);
    }
    // Return transfers and the storage for child frames are implicit in the output.
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        const operation = source.code.body.row(id).operation;
        let first: OperationId | null = null;
        if (is<Leave>(operation)) {
            const result = resultAt(source, id);
            if (result === null || plan.variables.returned(result) || plan.homes.stored(result)) continue;
            const spot = plan.variables.at(result);
            if (spot === null) continue;
            first = plan.levels.at(spot);
        } else if (!is<Call>(operation) || !wildcardCell(source, id, operation)) continue;
        outerLoops(source, plan.outline, id, first);
    }
}

export type { Plan };

export function planBody(source: mut<Source>, link: mut<Link>): Plan {
    const plan = new Plan(source);
    if (source.visits) captures(source, link, plan);
    return move(plan);
}

// What is known about a body before it is written.
class Plan {
    readonly appends: Appends;
    readonly outline: Outline;
    readonly projection: Projection;
    readonly levels: Levels;
    readonly literals: Literals;
    readonly variables: Variables;
    readonly points: Points;
    readonly homes: Homes;

    constructor(source: mut<Source>) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const points = new Points(outline, levels, source.code, source.running);
        const literals = new Literals(source, outline);
        const spaces = new Spaces(source, outline);
        const retained = spaces.kept(source.code, source.layout.releasing);
        const projection = project(source.program, source.layout.bodies, source.body, retained);
        keepResults(source, projection);
        this.appends = new Appends(source);
        const variables = new Variables(source, outline, levels, projection, literals);
        let homes = new Homes(source, outline, levels, variables, points);
        homes.groups(source, levels, variables, points);
        homes.join(source, spaces);
        for (let position: uint32 = 0; position < source.code.body.slotCount(); position += 1) {
            const slot = new Id<Slot>(position);
            if (homes.field(slot)) source.hold(slot);
        }
        this.literals = move(literals);
        this.variables = move(variables);
        this.points = move(points);
        this.homes = move(homes);
        this.projection = move(projection);
        this.outline = move(outline);
        this.levels = move(levels);
    }

    // After a suspension or a loop that a break leaves, can a group still test the resume number?
    testsAfter(source: Source, id: OperationId): boolean {
        let at = id;
        let through = true;
        while (true) {
            if (through && this.points.follows(at)) return true;
            const block = this.levels.operation(at).block;
            if (block === 0) return false;
            at = new Id<OperationRow>(this.outline.owner(block) - 1);
            const around = source.code.body.row(at).operation;
            if (is<Loop>(around)) return true;
            if (is<Protect>(around)) {
                // An exit can still pass through a handler or finalizer.
                if (this.points.within(at).last > this.points.within(id).last) return true;
                through = true;
            } else if (is<Choose>(around)) {
                if (!source.completes(this.levels.last(block))) through = false;
            }
        }
    }
}
