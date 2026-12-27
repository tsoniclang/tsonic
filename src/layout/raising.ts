import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Block } from "@core/storage/block";
import type { BodyRows } from "@core/bodies/body";
import { Call } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { InstanceKey } from "@core/storage/key";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ScopeExit } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import { is, type mut, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import { Exits } from "@program/targets/exits";
import { Outline } from "@program/rows/outline";
import type { Program } from "@program/rows/program";
import { Releases } from "@program/targets/releases";
import type { TypeRow } from "@types/rows/type-rows";
import type { Releasing } from "./release.js";

// Which operations and bodies can end with an error with the closed types of the program, also of a release. The facts of a body
// belong to all its instances, and for a type parameter they do not know whether a release can fail.
export class Raising {
    // By body: the number of its first operation in `marks`.
    private bases: Uint32Vector;
    private marks: Uint32Vector;
    // One for a body from which an error can come out.
    private bodies: Uint32Vector;

    constructor(program: Program, list: BodyList, releasing: Releasing) {
        this.bases = zeros(list.count);
        this.bodies = zeros(list.count);
        let total: uint32 = 0;
        for (let body: uint32 = 0; body < list.count; body += 1) {
            this.bases.replace(body, total);
            const allOperations = list.code(program, body).body.rows.operations.count();
            total += allOperations;
        }
        this.marks = zeros(total);
        let some = false;
        for (let position: uint32 = 0; position < program.types.count(); position += 1) if (releasing.throws(new Id<TypeRow>(position))) some = true;
        for (let body: uint32 = 0; body < list.count; body += 1) {
            const code = list.code(program, body);
            this.known(code, body);
            if (some) this.releases(program, releasing, code, body);
        }
        // From the called bodies to their callers, until nothing changes.
        let changes = true;
        while (changes) {
            changes = false;
            for (let body = list.count; body > 0; body -= 1) if (this.follow(program, list, body - 1)) changes = true;
        }
    }

    // What fails by itself. A call of a body of the program has the answer of that body.
    private known(this: mut<Raising>, code: Verified, body: uint32): void {
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (code.facts.operations.at(id).fails && instanceOf(code.body.rows, id) === null) this.raise(body, id);
        }
    }

    // Whether the body raises now, and did not before.
    private follow(this: mut<Raising>, program: Program, list: BodyList, body: uint32): boolean {
        const code = list.code(program, body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const callee = instanceOf(code.body.rows, id);
            // The error of a body that waits comes with its result.
            if (callee === null || this.bodies.at(callee) === 0 || suspends(program, list, callee)) continue;
            this.raise(body, id);
        }
        if (this.bodies.at(body) !== 0 || !this.block(code, body, code.body.root)) return false;
        this.bodies.replace(body, 1);
        return true;
    }

    private raise(this: mut<Raising>, body: uint32, id: OperationId): void {
        const place = this.bases.at(body) + id.position;
        this.marks.replace(place, 1);
    }

    // The error of a release at the end of a scope comes out of this scope.
    private releases(this: mut<Raising>, program: Program, releasing: Releasing, code: Verified, body: uint32): void {
        const outline = new Outline(code.body);
        const lists = new Releases(code, releasing.owners, zeros(code.facts.releases.count()));
        const exits = new Exits(code, program.types, releasing.owners, lists, outline);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (exits.replacedThrows(id) || exits.shortensThrows(id)) this.raise(body, id);
        }
        for (let position: uint32 = 0; position < code.facts.exits.count(); position += 1) {
            const exit = code.facts.exits.at(new Id<ScopeExit>(position));
            if (!lists.throws(lists.of(exit.releases))) continue;
            const owner = outline.owner(outline.scope(exit.scope));
            if (owner === 0) this.bodies.replace(body, 1);
            else this.raise(body, new Id<OperationRow>(owner - 1));
        }
    }

    // Whether an error can come out of a call of the body.
    body(body: uint32): boolean { return this.bodies.at(body) !== 0; }
    // Whether one can come out of the operation. For a scope it is only one of its own releases.
    operation(body: uint32, id: OperationId): boolean { return this.marks.at(this.bases.at(body) + id.position) !== 0; }

    // Whether an error can leave the block.
    block(code: Verified, body: uint32, block: Block): boolean {
        for (let position: uint32 = 0; position < block.count; position += 1) {
            if (this.leaves(code, body, code.body.rows.operation(block, position))) return true;
        }
        return false;
    }

    private leaves(code: Verified, body: uint32, id: OperationId): boolean {
        if (this.operation(body, id)) return true;
        const operation = code.body.rows.operations.at(id).operation;
        if (is<Leave>(operation)) return is<ThrowExit>(operation.exit);
        if (is<Scope>(operation)) return this.block(code, body, operation.body);
        if (is<Choose>(operation)) return this.block(code, body, operation.yes) || this.block(code, body, operation.no);
        if (is<Loop>(operation)) return this.block(code, body, operation.body) || this.block(code, body, operation.step);
        if (!is<Protect>(operation)) return false;
        const handler = operation.handler;
        const finalizer = operation.finalizer;
        // Nothing reaches the handler of a body that does not fail.
        if (this.block(code, body, operation.body) && (handler === null || this.block(code, body, handler.body))) return true;
        return finalizer !== null && this.block(code, body, finalizer.body);
    }
}

// The number of the body that a call names, or null.
function instanceOf(rows: BodyRows, id: OperationId): uint32 | null {
    const operation = rows.operations.at(id).operation;
    if (!is<Call>(operation)) return null;
    const target = operation.target;
    return is<Id<InstanceKey>>(target) ? target.position : null;
}

function suspends(program: Program, list: BodyList, body: uint32): boolean {
    const form = list.form(program, body);
    return form.waits || form.yields;
}
