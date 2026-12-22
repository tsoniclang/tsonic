import type { Arena } from "../base/arena.js";
import { IdList } from "../base/id-list.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import type { Block } from "../core/block.js";
import type { Body } from "../core/body.js";
import { Builder } from "../core/builder.js";
import type { Constant } from "../core/constant.js";
import { Scope } from "../core/control.js";
import type { InstanceId } from "../core/key.js";
import type { LoopId, ScopeId } from "../core/marks.js";
import type { Operation, OperationRow } from "../core/operation.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Step } from "../core/place.js";
import { Slot, type SlotId, SlotName } from "../core/slot.js";
import { chargeBodies } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, move, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { NodeId } from "../syntax/node.js";
import { type Kind, kindNever, kindVoid } from "../types/domains.js";
import { type PassingMode, type TypeId } from "../types/type-rows.js";
import type { BodyResult, TypedBody } from "../typing/body.js";
import type { ExpressionId } from "../typing/expressions.js";
import type { Local, LocalId } from "../typing/locals.js";
import type { Selected } from "../typing/targets.js";

export interface Targets {
    instance(target: Selected): InstanceId;
    resultAccess(target: Selected): PassingMode;
    parameter(target: Selected, position: uint32): TypeId | null;
    alternativeCount(type: TypeId): uint32;
    alternative(type: TypeId, position: uint32): TypeId;
    access(target: Selected, position: uint32): PassingMode;
    primitive(kind: Kind): TypeId;
    size(extent: TypeId): uint32;
    kind(type: TypeId): Kind;
    open(type: TypeId): boolean;
    receiver(node: NodeId): NodeId | null;
    span(node: NodeId): Span;
}

class PendingBlock {
    readonly scope: ScopeId;
    readonly loop: LoopId | null;
    operations: IdList<OperationRow>;

    constructor(scope: ScopeId, loop: LoopId | null) {
        this.scope = scope;
        this.loop = loop;
        this.operations = new IdList<OperationRow>();
    }
}

function slotName(local: Local): SlotName {
    return new SlotName(local.name, new Origin(local.site, roleWritten));
}

export class Frame {
    readonly targets: borrow<Targets, targets>;
    constants: mut<Arena<Constant>, constants>;
    private reports: mut<Reports, reports>;
    private indices: PairIndex;
    private steps: IdList<Step>;
    builder: Builder;
    private locals: IdList<Slot>;
    readonly result: SlotId | null;
    readonly output: BodyResult;
    private blocks: List<PendingBlock>;

    constructor(body: TypedBody, targets: Targets, constants: mut<Arena<Constant>>, reports: mut<Reports>) {
        this.indices = new PairIndex();
        this.steps = new IdList<Step>();
        let builder = new Builder();
        let locals = new IdList<Slot>();
        for (let i: uint32 = 0; i < body.rows.locals.parameterCount(); i += 1) {
            const input = body.rows.locals.at(new Id<Local>(i));
            locals.append(builder.input(input.type, input.content, slotName(input)));
        }
        this.output = body.result;
        const kind = targets.kind(body.result.type);
        this.result = kind.same(kindVoid) || kind.same(kindNever) ? null : builder.result(body.result.type, body.result.access);
        let blocks = createList<PendingBlock>();
        appendRow(blocks, new PendingBlock(builder.root, null));
        this.blocks = move(blocks);
        this.builder = move(builder);
        this.locals = move(locals);
        this.constants = constants;
        this.targets = targets;
        this.reports = reports;
    }

    // The same projection may be expanded on different arms. Each builds its own core step.
    remember(this: mut<Frame>, element: ExpressionId, step: Id<Step>): void {
        const prior = this.indices.insert(element.position, 0, this.steps.count());
        if (prior === null) this.steps.append(step);
        else this.steps.replace(prior, step);
    }

    index(element: ExpressionId): Id<Step> {
        const at = this.indices.lookup(element.position, 0);
        if (at === null) throw new Error("Missing evaluated array index");
        return this.steps.at(at);
    }

    admit(this: mut<Frame>, node: NodeId): boolean {
        return this.reports.admitWork(chargeBodies, 1, this.targets.span(node));
    }

    stopped(): boolean { return this.reports.stopped(); }

    scope(): ScopeId { return rowAt(this.blocks, rowCount(this.blocks) - 1).scope; }
    loop(): LoopId | null { return rowAt(this.blocks, rowCount(this.blocks) - 1).loop; }

    declare(this: mut<Frame>, id: LocalId, local: Local): void {
        if (this.locals.count() !== id.position) throw new Error("Unexpected order of local declarations");
        const scope = this.scope();
        this.locals.append(this.builder.local(local.type, local.content, slotName(local), scope));
    }

    slot(local: LocalId): SlotId { return this.locals.at(local.position); }

    beginExpression(this: mut<Frame>): void {
        const scope = this.builder.scope();
        const loop = this.loop();
        this.begin(scope, loop);
    }

    endExpression(this: mut<Frame>, origin: Origin): void {
        const scope = this.scope();
        const block = this.end();
        this.emit(origin, new Scope(scope, block));
    }

    temporary(this: mut<Frame>, type: TypeId): SlotId {
        const scope = this.scope();
        return this.builder.temporary(type, scope);
    }

    emit(this: mut<Frame>, origin: Origin, operation: Operation): void {
        const index = rowCount(this.blocks) - 1;
        this.builder.append(editRow(this.blocks, index).operations, origin, operation);
    }

    begin(this: mut<Frame>, scope: ScopeId, loop: LoopId | null): void {
        appendRow(this.blocks, new PendingBlock(scope, loop));
    }

    arm(this: mut<Frame>): void {
        const scope = this.scope();
        const loop = this.loop();
        this.begin(scope, loop);
    }

    end(this: mut<Frame>): Block {
        const block = popRow(this.blocks);
        return this.builder.rows.block(block.operations);
    }

    finish(this: owned<Frame>): Body {
        if (rowCount(this.blocks) !== 1) throw new Error("Unfinished control blocks");
        const root = this.end();
        const empty = new Builder();
        const builder = move(this.builder);
        this.builder = move(empty);
        return move(builder).finish(root, this.result);
    }
}
