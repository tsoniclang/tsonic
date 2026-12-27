import { Id } from "@base/identity/id";
import { zeros } from "@base/identity/uint32-vector";
import { Choose, Leave, Loop, Protect, ReturnExit } from "@core/operations/control";
import { wayLeft } from "@core/bodies/edge";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeExit } from "@core/bodies/release";
import type { Slot, SlotId } from "@core/storage/slot";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { Exits } from "@program/targets/exits";
import { Outline, Spot } from "@program/rows/outline";
import { Releases } from "@program/targets/releases";
import { guarded } from "../control/finalizer.js";
import { Appends } from "./append.js";
import { Homes } from "./home.js";
import { Levels } from "./level.js";
import { Literals } from "./literal.js";
import { Points } from "./point.js";
import type { Source } from "../frame/source.js";
import { Spaces } from "./space.js";
import { Variables } from "./variable.js";

// The slot of the value that a `return` gives, or null.
function resultAt(source: Source, id: OperationId): SlotId | null {
    const operation = source.code.body.rows.operations.at(id).operation;
    if (!is<Leave>(operation)) throw new Error("Expected a leaving operation");
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}

// Marks each `try` with a handler that a `return`, `break` or `continue` of its body leaves, if a release further out can fail then:
// the handler must not get this error. The result has a variable then.
function cross(source: mut<Source>, outline: Outline, releases: Releases, exits: Exits): void {
    let marks = zeros(source.code.body.rows.operations.count());
    let results = zeros(source.code.body.rows.slots.count());
    for (let position: uint32 = 0; position < source.code.facts.exits.count(); position += 1) {
        const exit = source.code.facts.exits.at(new Id<ScopeExit>(position));
        if (!exit.edge.way.same(wayLeft) || !releases.throws(releases.of(exit.releases))) continue;
        const value = resultAt(source, exit.edge.operation);
        if (value !== null) results.replace(value.position, 1);
        let block = outline.spot(exit.edge.operation).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            const around = source.code.body.rows.operations.at(owner).operation;
            const handled = is<Protect>(around) && around.finalizer === null && !outline.last(block);
            if (handled && !guarded(outline, owner, exit.scope)) marks.replace(owner.position, 1);
            block = outline.spot(owner).block;
        }
    }
    for (let position: uint32 = 0; position < marks.count(); position += 1) if (marks.at(position) !== 0) source.cross(new Id<OperationRow>(position));
    for (let position: uint32 = 0; position < results.count(); position += 1) if (results.at(position) !== 0) source.hold(new Id<Slot>(position));
}

// What is known about a body before it is written.
export class Plan {
    readonly appends: Appends;
    readonly outline: Outline;
    readonly spaces: Spaces;
    readonly releases: Releases;
    readonly exits: Exits;
    readonly levels: Levels;
    readonly literals: Literals;
    readonly variables: Variables;
    readonly points: Points;
    readonly homes: Homes;

    constructor(source: mut<Source>) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const points = new Points(outline, levels, source.code);
        const literals = new Literals(source, outline);
        const object = source.object;
        const spaces = new Spaces(source.code, source.layout.releasing, object, outline);
        const releases = new Releases(source.code, source.layout.releasing.owners, spaces.kept(source.code, source.layout.releasing));
        const exits = new Exits(source.code, source.program.types, source.layout.releasing.owners, releases, outline);
        cross(source, outline, releases, exits);
        const variables = new Variables(source, outline, levels, releases, literals);
        let homes = new Homes(source, outline, levels, points, variables);
        homes.join(spaces);
        for (let position: uint32 = 0; position < source.code.body.rows.slots.count(); position += 1) {
            const slot = new Id<Slot>(position);
            if (homes.field(slot)) source.hold(slot);
        }
        this.appends = new Appends(source, outline, releases);
        this.exits = move(exits);
        this.literals = move(literals);
        this.variables = move(variables);
        this.points = move(points);
        this.homes = move(homes);
        this.spaces = move(spaces);
        this.releases = move(releases);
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
            const around = source.code.body.rows.operations.at(at).operation;
            if (is<Loop>(around)) return true;
            if (is<Protect>(around)) {
                // An exit can still pass through a handler or finalizer.
                if (this.points.within(at).last > this.points.within(id).last) return true;
                through = true;
            } else if (is<Choose>(around)) {
                const last = new Spot(block, this.outline.size(block) - 1);
                if (!source.completes(this.outline.operation(source.code.body.rows, last))) through = false;
            }
        }
    }
}
