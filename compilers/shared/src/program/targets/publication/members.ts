import { Call as Invoke, releasedElement } from "../../../core/operations/call.js";
import type { RangeEffects } from "../control/exits.js";
import type { Facts } from "../selection/facts.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { BodyList } from "../../rows/body-list.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Body, TemplateTypes } from "../../../core/bodies/body.js";
import { Call, FunctionValue } from "../../../core/bodies/expressions.js";
import { type BodyStamp, ExpressionRef, type Point } from "../../../core/bodies/structure.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import {
    type BodyId,
    type ExternalId,
    type ExternalKey,
    InstanceKey,
    OverloadKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { Error, type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import {
    type PublishedExpression,
    copyTarget,
    CallbackSupplier,
    CallEffects,
    Declared,
    Host,
    Invocation,
} from "../control/bodies.js";
import type { Use } from "../control/events.js";
import type { LoanNeeds, StorageNeeds, StorageUses } from "../selection/storage.js";
import type { Selection } from "./select.js";

export class PlaceNeeds {
    address: boolean;
    replaces: boolean;
    backing: boolean;
    escapes: boolean;
    direct: boolean;
    readOnly: boolean;
    loans: LoanNeeds | null;
    list: StorageNeeds | null;
    constructor() {
        this.address = false;
        this.replaces = false;
        this.backing = false;
        this.escapes = false;
        this.direct = true;
        this.readOnly = true;
        this.loans = null;
        this.list = null;
    }
}

class Phases {
    private statements: PairIndex;
    private expressions: PairIndex;
    constructor() {
        this.statements = new PairIndex();
        this.expressions = new PairIndex();
    }
    add(this: mut<Phases>, point: Point): void {
        const node = point.node;
        if (is<ExpressionRef>(node)) {
            this.expressions.insert(node.position, point.phase, 0);
        } else {
            this.statements.insert(node.position, point.phase, 0);
        }
    }
    has(point: Point): boolean {
        const node = point.node;
        return is<ExpressionRef>(node)
            ? this.expressions.lookup(node.position, point.phase) !== null
            : this.statements.lookup(node.position, point.phase) !== null;
    }
}

function source(program: Program, selected: Selection, number: uint32): borrow<TemplateTypes, program> {
    const open: borrow<TemplateTypes | null> = selected.facts.bodies.code(program, number).body.rows.template;
    if (open === null) {
        throw new Error("Missing application correspondence");
    }
    return open;
}

// Keep stable coordinates while combining effects. The call itself belongs to Selection.
function reached(selected: Selection, calls: PairIndex, index: uint32): borrow<Invocation, selected> {
    const body = selected.body(calls.leftAt(index), new Host());
    const kind: borrow<PublishedExpression> = body.expression(body.expressionRef(calls.rightAt(index))).kind;
    if (!is<Call<Use, Invocation>>(kind)) {
        throw new Error("Expected a reached invocation");
    }
    return kind.target;
}

function callbacks(selected: Selection, calls: PairIndex, position: uint32): List<CallbackSupplier> | null {
    let present = false;
    let answer = createList<CallbackSupplier>();
    let seen = new PairIndex();
    for (let i: uint32 = 0; i < calls.count(); i += 1) {
        const input = rowAt(reached(selected, calls, i).suppliers, position);
        if (input === null) {
            continue;
        }
        present = true;
        for (let j: uint32 = 0; j < rowCount(input); j += 1) {
            const item = rowAt(input, j);
            let bits: uint32 = item.callExecutor ? 1 : 0;
            if (item.endExecutor) {
                bits += 2;
            }
            if (item.ownerExecutor) {
                bits += 4;
            }
            if (seen.insert(item.invocation, bits, 0) === null) {
                appendRow(answer, item);
            }
        }
    }
    return present ? move(answer) : null;
}

function contract(program: Program, key: InstanceKey | RequirementKey | OverloadKey): TypeId {
    if (is<OverloadKey>(key)) {
        return key.signature;
    }
    if (is<RequirementKey>(key)) {
        return key.signature;
    }
    if (key.made()) {
        const subject = key.owner;
        if (subject === null) {
            throw new Error("A checked copy lost its subject");
        }
        return subject;
    }
    return program.rows.declaredSignature(key.declaration()).type;
}

export class Members implements RangeEffects {
    private readonly ranges: Phases;
    private readonly failedRanges: Phases;
    private readonly program: borrow<Program, program>;
    private readonly selected: borrow<Selection, selected>;
    private readonly first: uint32;
    private readonly next: borrow<Uint32Vector, next>;
    private readonly open: borrow<TemplateTypes, program>;
    private readonly reached: Phases;
    private readonly failed: Phases;
    readonly owner: BodyStamp;
    readonly fails: boolean;
    readonly executor: boolean;

    constructor(program: Program, selected: Selection, first: uint32, next: Uint32Vector) {
        const list: borrow<BodyList> = selected.facts.bodies;
        const proof: borrow<Body> = list.written(program, first).body;
        const open: borrow<TemplateTypes | null> = proof.rows.template;
        if (open === null) {
            throw new Error("Missing source proof");
        }
        let executor = false;
        let fails = false;
        let ranges = new Phases();
        let failedRanges = new Phases();
        let reached = new Phases();
        let failed = new Phases();
        for (let at = first + 1; at !== 0; at = next.at(at - 1)) {
            const number = at - 1;
            const member = source(program, selected, number);
            if (
                member.path !== open.path ||
                list.written(program, number).body.rows.owner.serial !== proof.rows.owner.serial
            ) {
                throw new Error("Application belongs to another proof");
            }
            executor = executor || selected.facts.needsExecutor(number);
            fails = fails || selected.facts.failures.body(number);
            const code: borrow<Verified> = list.code(program, number);
            const body: borrow<Body> = code.body;
            for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
                const id = new Id<OperationRow>(i);
                const point = body.structure().link(id).point;
                const node = point.node;
                const generated = is<ExpressionRef>(node)
                    ? node.position >= member.expressions.count()
                    : node.position >= member.statementCount;
                if (generated) {
                    continue;
                }
                const original = body.sourcePhase(point);
                if (original.conversion) {
                    continue;
                }
                reached.add(original.point);
                const operation = body.row(id).operation;
                if (is<Invoke>(operation)) {
                    const element = releasedElement(program.types, operation.target);
                    if (element !== null) {
                        ranges.add(original.point);
                        if (selected.facts.failures.release(element)) {
                            failedRanges.add(original.point);
                        }
                    }
                }
                if (code.fails(id) && selected.facts.failures.operation(program, number, id)) {
                    failed.add(original.point);
                }
            }
        }
        this.program = program;
        this.selected = selected;
        this.open = open;
        this.first = first;
        this.next = next;
        this.owner = proof.rows.owner;
        this.executor = executor;
        this.fails = fails;
        this.failed = move(failed);
        this.reached = move(reached);
        this.ranges = move(ranges);
        this.failedRanges = move(failedRanges);
    }

    rangeFails(id: OperationId): boolean {
        const proof = this.selected.facts.bodies.written(this.program, this.first);
        const point = proof.body.structure().link(id).point;
        const original = proof.body.sourcePhase(point);
        if (original.conversion || !this.ranges.has(original.point)) {
            throw new Error("No selected operation supplies the written range");
        }
        return this.failedRanges.has(original.point);
    }

    operationFails(id: OperationId): boolean {
        const proof = this.selected.facts.bodies.written(this.program, this.first);
        const point = proof.body.structure().link(id).point;
        const node = point.node;
        if (
            is<ExpressionRef>(node)
                ? node.position >= this.open.expressions.count()
                : node.position >= this.open.statementCount
        ) {
            return proof.fails(id);
        }
        const original = proof.body.sourcePhase(point);
        return original.conversion || !this.reached.has(original.point)
            ? proof.fails(id)
            : this.failed.has(original.point);
    }

    place(slot: SlotId): PlaceNeeds {
        const facts: borrow<Facts> = this.selected.facts;
        let result = new PlaceNeeds();
        let seen = false;
        if (slot.position < this.open.slots.count()) {
            const original = this.open.sourceSlot(slot.position);
            for (let at = this.first + 1; at !== 0; at = this.next.at(at - 1)) {
                const n = at - 1;
                const position = source(this.program, this.selected, n).localSlot(original);
                if (position === null) {
                    continue;
                }
                seen = true;
                const local = new Id<Slot>(position);
                const node = facts.loans.nodes.slot(n, local);
                const storage: borrow<StorageUses> = facts.storage;
                result.address = result.address || storage.requiresAddress(node);
                result.replaces = result.replaces || storage.replaces(node);
                result.backing = result.backing || storage.requiresBacking(node);
                result.escapes = result.escapes || facts.lifetimes.escapes(node);
                result.direct = result.direct && facts.dispatch.directCallOnly(n, local);
                const loan = storage.loans(node);
                const previous = result.loans;
                result.loans = previous === null ? loan : previous.join(loan);
                const needs = storage.needs(n, node);
                if (needs !== null) {
                    const stored = result.list;
                    result.list = stored === null ? needs : stored.join(needs);
                }
            }
        }
        result.direct = seen && result.direct;
        result.readOnly = seen && !result.replaces;
        return move(result);
    }

    functionValue(expression: uint32): BodyId | ExternalId | null {
        const original = this.open.sourceExpression(expression);
        for (let at = this.first + 1; at !== 0; at = this.next.at(at - 1)) {
            const number = at - 1;
            const position = source(this.program, this.selected, number).localExpression(original);
            if (position === null) {
                continue;
            }
            const member = this.selected.body(number, new Host());
            const site = member.expression(member.expressionRef(position));
            const kind: borrow<PublishedExpression> = site.kind;
            if (site.reachable && is<FunctionValue<Use>>(kind)) {
                return kind.functionId;
            }
        }
        return null;
    }

    call(expression: uint32, id: OperationId, inputs: uint32, acknowledged: boolean): Invocation | null {
        if (expression >= rowCount(this.open.calls)) {
            return null;
        }
        const original = this.open.sourceExpression(expression);
        const key = rowAt(this.open.calls, expression);
        let calls = new PairIndex();
        let executor = false;
        let retained = false;
        let fails = this.operationFails(id);
        for (let at = this.first + 1; at !== 0; at = this.next.at(at - 1)) {
            const n = at - 1;
            const position = source(this.program, this.selected, n).localExpression(original);
            if (position === null) {
                continue;
            }
            const member = this.selected.body(n, new Host());
            const site = member.expression(member.expressionRef(position));
            const kind: borrow<PublishedExpression> = site.kind;
            if (!site.reachable || !is<Call<Use, Invocation>>(kind)) {
                continue;
            }
            const call: borrow<Invocation> = kind.target;
            if (rowCount(call.suppliers) !== inputs || call.acknowledged !== acknowledged) {
                throw new Error("Inconsistent call shape at a written site");
            }
            calls.insert(n, position, 0);
            executor = executor || call.requiresExecutor;
            retained = retained || call.retainsTask;
            fails = fails || call.fails;
        }
        let supplied = createList<List<CallbackSupplier> | null>();
        for (let i: uint32 = 0; i < inputs; i += 1) {
            const input = callbacks(this.selected, calls, i);
            appendRow<List<CallbackSupplier> | null>(supplied, move(input));
        }
        let effects = new CallEffects(fails, executor, acknowledged, retained, move(supplied));
        const native = calls.count() !== 0 && is<Id<ExternalKey>>(reached(this.selected, calls, 0).target);
        if (
            key !== null &&
            (is<RequirementKey | OverloadKey>(key) ||
                key.made() ||
                (!native &&
                    (calls.count() === 0 ||
                        key.actuals.open ||
                        (key.owner !== null && this.program.types.open(key.owner)))))
        ) {
            return new Invocation(move(effects), new Declared(key), new Host(), contract(this.program, key), null);
        }
        if (calls.count() === 0) {
            return null;
        }
        const first = reached(this.selected, calls, 0);
        effects.scopedWorker = first.scopedWorker;
        return new Invocation(move(effects), copyTarget(first.target), first.domain, first.signature, first.device);
    }
}
