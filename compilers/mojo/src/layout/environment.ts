import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import type { OperationRow } from "@core/operations/operation";
import type { Origin } from "@core/storage/origin";
import type { Slot } from "@core/storage/slot";
import { type Action, RunEnd } from "@core/bodies/release";
import type { FunctionEnd, Verified } from "@core/bodies/verified";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import type { Outside } from "@program/types/outside";
import type { Selection } from "@program/targets/selection/selection";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import { Stays } from "@program/targets/control/stays";
import type { TypeId } from "@types/rows/type-rows";
import { forwarded } from "./thread.js";

// Where the environment of each closure lies.
export class Environments {
    readonly unresolvedJob: Origin | null;
    // By closure: one if its environment is in a block.
    private blocks: Uint32Vector;
    // The original arrow determines which captures may be consumed. A
    // repeatable supplier keeps its discipline at a consuming destination.
    private consuming: Uint32Vector;
    // By type: one for a function type of which some value has an environment in a block.
    private owners: Uint32Vector;
    // §35.1. Environments that stay in the creating frame also need a field at dispatch.
    private capturedTypes: Uint32Vector;

    // Where each closure gets its captures. Only a proved end can use their original suppliers.
    private creators: Uint32Vector;
    private builds: Uint32Vector;
    private direct: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const bodies: borrow<BodyList> = selection.bodies;
        const count = program.closures();
        this.creators = zeros(count);
        this.builds = zeros(count);
        this.direct = zeros(count);
        let blocks = zeros(count);
        this.unresolvedJob = forwarded(program, selection, blocks);
        this.blocks = move(blocks);
        this.consuming = zeros(count);
        this.owners = zeros(program.types.count());
        this.capturedTypes = zeros(program.types.count());
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code: borrow<Verified> = bodies.code(program, body);
            const stays = new Stays(code);
            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const operation = code.body.row(id).operation;
                // An environment without captures is a constant.
                if (!is<ClosureBuild>(operation)) {
                    continue;
                }
                this.creators.replace(operation.body.position, body);
                this.builds.replace(operation.body.position, id.position);
                if (operation.captures.count === 0) {
                    continue;
                }
                const type = code.body.slot(operation.result).type;
                if (program.callableOnce(type)) {
                    this.consuming.replace(operation.body.position, 1);
                }
                if (selection.index.body(body)) {
                    this.capturedTypes.replace(type.position, 1);
                }
                if (this.blocks.at(operation.body.position) === 0 && stays.inside(program, id)) {
                    continue;
                }
                this.blocks.replace(operation.body.position, 1);
                this.owners.replace(code.body.slot(operation.result).type.position, 1);
            }
        }
    }

    private ends(this: mut<Environments>, program: Program, bodies: BodyList, releasing: Releasing): void {
        let known = new IdList<ClosureKey>();
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code: borrow<Verified> = bodies.code(program, body);
            for (let position: uint32 = 0; position < code.actionCount(); position += 1) {
                const work = code.action(new Id<Action>(position)).work;
                if (!is<RunEnd>(work)) {
                    continue;
                }
                const step = code.release(work.step);
                if (releasing.throws(step.type)) {
                    mark(known, code.end(step.place));
                }
            }
        }
        // A known release can itself end functions in the environment.
        while (known.count() !== 0) {
            const id = known.pop();
            if (this.direct.at(id.position) !== 0) {
                continue;
            }
            this.direct.replace(id.position, 1);
            const body: borrow<Body> = program.closure(id).code.body;
            for (let position: uint32 = 0; position < body.captures.count; position += 1) {
                const slot = body.slot(body.at<Slot>(body.captures, position));
                if (slot.content.owned() && releasing.throws(slot.type)) {
                    mark(known, this.captured(program, bodies, id, position));
                }
            }
        }
    }

    needsEnd(id: ClosureId): boolean {
        return this.direct.at(id.position) !== 0;
    }

    captured(program: Program, bodies: BodyList, id: ClosureId, position: uint32): FunctionEnd | null {
        const code: borrow<Verified> = bodies.code(program, this.creators.at(id.position));
        const build = code.body.row(new Id<OperationRow>(this.builds.at(id.position))).operation;
        if (!is<ClosureBuild>(build)) {
            throw new Error("Expected the construction of a closure");
        }
        const value = code.body.capture(code.body.at(build.captures, position)).value;
        return code.end(value);
    }

    // An environment that contains something with a planned release is in a block too, so that only the release of the function
    // value has to know about it.
    planned(this: mut<Environments>, program: Program, bodies: BodyList, releasing: Releasing): void {
        this.ends(program, bodies, releasing);
        for (let position: uint32 = 0; position < this.blocks.count(); position += 1) {
            const id = new Id<ClosureKey>(position);
            const body: borrow<Body> = program.closure(id).code.body;
            for (let capture: uint32 = 0; capture < body.captures.count; capture += 1) {
                const slot = body.slot(body.at<Slot>(body.captures, capture));
                if (slot.content.owned() && releasing.has(slot.type)) {
                    this.blocks.replace(position, 1);
                }
            }
        }
    }

    once(closure: ClosureId): boolean {
        return this.consuming.at(closure.position) !== 0;
    }
    block(closure: ClosureId): boolean {
        return this.blocks.at(closure.position) !== 0;
    }
    functionObject(type: TypeId, outside: Outside): boolean {
        return this.capturedTypes.at(type.position) !== 0 || outside.gives(type);
    }
    owned(type: TypeId): boolean {
        return this.owners.at(type.position) !== 0;
    }
}

function mark(known: mut<IdList<ClosureKey>>, end: FunctionEnd | null): void {
    if (end !== null && end.closure !== null) {
        known.append(end.closure);
    }
}
