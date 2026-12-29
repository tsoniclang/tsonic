import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { Call, bodyOfTarget } from "../../core/operations/call.js";
import { InstanceKey } from "../../core/storage/key.js";
import { roleWritten } from "../../core/storage/origin.js";
import type { GroupCode } from "../../instances/template.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Body } from "../../core/bodies/body.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Declaration, DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { Unresolved } from "../../typing/rows/returned.js";
import type { Demand } from "../applications/demand.js";
import { check, generic, type BodyOutput, type Source } from "../applications/translation.js";

// Keep the selections made during the actual publication of a body and its arrows.
export class ObservedBody {
    readonly instance: uint32;
    readonly key: InstanceKey;
    readonly signature: TypeId;
    readonly relocation: PairIndex | null;
    readonly calls: PairIndex;

    constructor(
        instance: uint32,
        key: InstanceKey,
        signature: TypeId,
        relocation: owned<PairIndex | null>,
        code: GroupCode,
    ) {
        this.instance = instance;
        this.key = key;
        this.signature = signature;
        this.relocation = move(relocation);
        let calls = new PairIndex();
        for (let i: uint32 = 0; i < code.count(); i += 1) {
            const verified = code.at(i);
            for (let id = verified.nextReached(0); id !== null; id = verified.nextReached(id.position + 1)) {
                const row = verified.body.row(id);
                const call = row.operation;
                if (!is<Call>(call) || !row.origin.role.same(roleWritten)) {
                    continue;
                }
                const target = bodyOfTarget(call.target);
                if (is<Id<InstanceKey>>(target)) {
                    const node = row.origin.node.position;
                    // Two different targets at one origin do not identify a unique instance.
                    const seen = calls.insert(node, 0, target.position);
                    if (seen !== null && seen !== target.position) {
                        calls.insert(node, 1, 0);
                    }
                }
            }
        }
        this.calls = move(calls);
    }
}

export class RefusedSource implements ImplicitlyCopyable {}

// A helper can enter a template, one or more private requests, and the executable.
export class Sources {
    applications: Arena<ObservedBody> | null;
    // Only final translations outside the working cache. Never a new source for compilation.
    retired: Arena<Source> | null;
    private positions: PairIndex;
    private checked: Arena<Source>;
    // Completed translations that no longer need their typed rows.
    private translated: Uint32Vector;
    private marked: IdList<Declaration>;
    // Those whose check gave a finding.
    private refused: IdList<Declaration>;
    saving: boolean;
    applied: boolean;
    // The constants have run, so every value is there.
    settled: boolean;

    constructor() {
        this.positions = new PairIndex();
        this.checked = new Arena<Source>();
        this.applications = null;
        this.retired = null;
        this.translated = new Uint32Vector(0xffff_ffff);
        this.marked = new IdList<Declaration>();
        this.refused = new IdList<Declaration>();
        this.saving = false;
        this.applied = false;
        this.settled = false;
    }

    // The functions whose requests run with the program. If a generic function has some, every call can lead to one.
    select(this: mut<Sources>, bindings: Bindings, headers: Headers): void {
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            if (!bindings.hasRequests(id) || !headers.hasBody(bindings, id) || !generic(bindings, headers, id)) {
                continue;
            }
            this.applied = true;
            break;
        }
        for (let i: uint32 = 0; i < bindings.count(); i += 1) {
            const id = bindings.declarationAt(i);
            const literal = bindings.hasSlash(id);
            if (!literal && !this.applied && !bindings.hasRequests(id)) {
                continue;
            }
            if (headers.hasBody(bindings, id) && (literal || !generic(bindings, headers, id))) {
                this.marked.append(id);
            }
        }
    }

    // One that came later, from a text of `code`.
    mark(this: mut<Sources>, id: DeclarationId): void {
        this.marked.append(id);
    }

    retainedCount(): uint32 {
        const retired: borrow<Arena<Source> | null> = this.retired;
        if (retired === null) {
            return this.positions.count();
        }
        return this.positions.count() + retired.count();
    }

    retained(index: uint32): borrow<Source, this> {
        // The cache can also contain superseded rows. Only the live index refers to a committed answer.
        const count = this.positions.count();
        if (index < count) {
            return this.at(new Id<Declaration>(this.positions.leftAt(index)));
        }
        const retired: borrow<Arena<Source> | null> = this.retired;
        if (retired === null) {
            throw new Error("No retired source at this position");
        }
        return retired.at(new Id<Source>(index - count));
    }

    has(id: DeclarationId): boolean {
        return this.positions.lookup(id.position, 0) !== null;
    }

    finished(id: DeclarationId): boolean {
        if (this.has(id)) {
            return !this.at(id).rows().awaiting;
        }
        return id.position < this.translated.count() && this.translated.at(id.position) !== 0;
    }

    // A body is checked once, for its result or for what it can run.
    keep(this: mut<Sources>, id: DeclarationId, source: owned<Source>): void {
        this.positions.insert(id.position, 0, this.checked.add(move(source)).position);
    }

    at(id: DeclarationId): borrow<Source, this> {
        const position = this.positions.lookup(id.position, 0);
        if (position === null) {
            throw new Error("Missing source for a required operand");
        }
        return this.checked.at(new Id<Source>(position));
    }

    // These bodies are checked again when somebody asks for them.
    private without(this: mut<Sources>, left: PairIndex): void {
        let kept = new PairIndex();
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) {
            const id = this.positions.leftAt(i);
            const position = this.positions.lookup(id, 0);
            if (position === null) {
                throw new Error("Missing checked source");
            }
            if (left.lookup(id, 0) === null) {
                kept.insert(id, 0, position);
            }
        }
        this.positions = move(kept);
    }

    // All values are there, and these bodies were checked without one of them.
    forget(this: mut<Sources>): void {
        let left = new PairIndex();
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) {
            const id = this.positions.leftAt(i);
            const position = this.positions.lookup(id, 0);
            if (position === null) {
                throw new Error("Missing checked source");
            }
            if (this.checked.at(new Id<Source>(position)).rows().awaiting) {
                left.insert(id, 0, 0);
            }
        }
        this.without(left);
    }

    // The findings of a search are gone, so the bodies have to give them again.
    forgetRefused(this: mut<Sources>): void {
        if (this.refused.count() === 0) {
            return;
        }
        let left = new PairIndex();
        for (let i: uint32 = 0; i < this.refused.count(); i += 1) {
            left.insert(this.refused.at(i).position, 0, 0);
        }
        this.refused = new IdList<Declaration>();
        this.without(left);
    }

    selected(): IdList<Declaration> {
        let result = new IdList<Declaration>();
        for (let i: uint32 = 0; i < this.marked.count(); i += 1) {
            result.append(this.marked.at(i));
        }
        return move(result);
    }

    translate(
        this: mut<Sources>,
        headers: mut<Headers>,
        demand: mut<Demand>,
        id: DeclarationId,
        output: mut<BodyOutput>,
        reports: mut<Reports>,
    ): List<Body> | RefusedSource | null {
        const prior = this.positions.lookup(id.position, 0);
        if (prior !== null) {
            return this.checked.at(new Id<Source>(prior)).define(headers, demand, output, reports);
        }
        const before = reports.findingCount();
        const source = check(demand.bindings, headers, id, reports);
        if (reports.findingCount() !== before) {
            this.refused.append(id);
        }
        if (is<Unresolved>(source)) {
            throw new Error("A function without a result in a program");
        }
        if (source === null) {
            return reports.findingCount() !== before ? new RefusedSource() : null;
        }
        const result = source.define(headers, demand, output, reports);
        if (this.saving) {
            this.keep(id, move(source));
        } else if (result !== null && this.settled && !reports.trying() && !source.rows().awaiting) {
            this.translated.extend(id.position + 1);
            this.translated.replace(id.position, 1);
            if (this.retired !== null) {
                this.retired.add(move(source));
            }
        }
        return move(result);
    }
}
