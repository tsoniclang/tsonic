import type { Quotes } from "../../types/rows/type-rows.js";
import type { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Block } from "../../core/storage/block.js";
import { type Body, Result } from "../../core/bodies/body.js";
import { LocalDeclaration, Builder } from "../../core/bodies/builder.js";
import { type BodyStamp, type Phase, type Point, ProofOnly, type StatementRef } from "../../core/bodies/structure.js";
import { Occurrences } from "./occurrences.js";
import type { CopyTarget, EvaluationTarget, Target } from "../../core/operations/call.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { Scope } from "../../core/operations/control.js";
import type {
    ClosureId,
    ClosureKey,
    DeliveryId,
    ExternalId,
    InstanceId,
    ModuleConstantId,
} from "../../core/storage/key.js";
import type { LoopId, ScopeId } from "../../core/storage/marks.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { Origin, type OriginRole, roleOmitted, roleWritten } from "../../core/storage/origin.js";
import type { Step, Taken } from "../../core/storage/place.js";
import { Write } from "../../core/operations/transfer.js";
import { Slot, type SlotId, SlotName } from "../../core/storage/slot.js";
import { chargeBodies } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    Error,
    is,
    type ImplicitlyCopyable,
    move,
    type borrow,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { RegionId } from "../../flow/regions.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type Kind, kindNever, kindVoid } from "../../types/domains/domains.js";
import { type PassingMode, type TypeId, type Input } from "../../types/rows/type-rows.js";
import { BodyResult, TypedBody } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import type { Local, LocalId } from "../../typing/rows/locals.js";
import type { Selected } from "../../typing/rows/targets.js";

// The closures of one group, by the node of the arrow.
export class Numbers {
    private positions: PairIndex;

    private readonly operand: boolean;

    constructor(operand: boolean) {
        this.positions = new PairIndex();
        this.operand = operand;
    }

    add(this: mut<Numbers>, arrow: NodeId, position: uint32): void {
        this.positions.insert(arrow.position, 0, position);
    }

    // A private operand can call a free local whose arrow belongs to the surrounding function.
    known(arrow: NodeId): ClosureId | null {
        const position = this.positions.lookup(arrow.position, 0);
        if (position !== null) {
            return new Id<ClosureKey>(position);
        }
        if (this.operand) {
            return null;
        }
        throw new Error("Arrow outside of the group");
    }

    at(arrow: NodeId): ClosureId {
        const value = this.known(arrow);
        if (value === null) {
            throw new Error("A built closure must belong to its group");
        }
        return value;
    }
}

// What the closure gets from the body around it. The region is the place in its own body.
export class Enclosed implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly name: SlotName;
    readonly region: RegionId;

    constructor(type: TypeId, content: PassingMode, name: SlotName, region: RegionId) {
        this.type = type;
        this.content = content;
        this.name = name;
        this.region = region;
    }
}

export class Surroundings {
    readonly owner: BodyStamp;
    readonly numbers: borrow<Numbers, numbers>;
    readonly inputs: List<Enclosed>;

    constructor(owner: BodyStamp, numbers: Numbers, inputs: owned<List<Enclosed>>) {
        this.owner = owner;
        this.numbers = numbers;
        this.inputs = move(inputs);
    }
}

export interface Targets {
    // `made`: the node is `code<F>(…)`.
    required(node: NodeId, made: boolean): Constant | ConstantId | ModuleConstantId | EvaluationTarget;
    copy(type: TypeId): InstanceId | CopyTarget | null;
    resize(list: TypeId): InstanceId | null;
    // A call carries the ordered quotation arguments until specialization.
    call(target: Selected, quotes: Quotes | null): Target;
    target(target: Selected): InstanceId | ExternalId;
    resultAccess(target: Selected): PassingMode;
    parameter(target: Selected, position: uint32): TypeId | null;
    alternativeCount(type: TypeId): uint32;
    alternative(type: TypeId, position: uint32): TypeId;
    job(target: Selected, position: uint32): InstanceId | null;
    access(target: Selected, position: uint32): PassingMode;
    primitive(kind: Kind): TypeId;
    // How an operation on a value of this type gets the input at this position.
    // The inputs and the result of a function type.
    convertsContract(from: TypeId, to: TypeId): boolean;
    callableOnce(type: TypeId): boolean;
    input(type: TypeId, position: uint32): Input;
    output(type: TypeId): PassingMode;
    size(extent: TypeId): uint32;
    // The type of the values of a map.
    kind(type: TypeId): Kind;
    open(type: TypeId): boolean;
    delivery(from: TypeId, seen: TypeId): DeliveryId;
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

export function slotName(local: Local, role: OriginRole): SlotName {
    return new SlotName(local.name, new Origin(local.site, role));
}

export class Frame {
    readonly targets: borrow<Targets, targets>;
    constants: mut<Arena<Constant>, constants>;
    private reports: mut<Reports, reports>;
    private indices: PairIndex;
    private steps: IdList<Step>;
    builder: Builder;
    occurrences: Occurrences;
    private loopStatements: List<StatementRef>;
    private key: ExpressionId | null;
    private subject: SlotId | null;
    private constantKey: ConstantId | null;
    // One plus the slot at each typed local. An outer name or an omitted declaration has no slot here.
    private locals: Uint32Vector;
    private captures: PairIndex;
    private readonly around: borrow<Surroundings, around>;
    readonly fragment: boolean;
    readonly output: BodyResult;
    // What the body gives, or null.
    private readonly result: Result | null;
    // The object that a constructor builds. Every return in it names this slot.
    readonly object: SlotId | null;
    // For the body and for each finalizer that is open one more than the slot of its returns, or zero.
    private results: Uint32Vector;
    // The block of the names of a pattern while its own scope is open.
    private naming: ScopeId | null;
    private blocks: List<PendingBlock>;

    constructor(
        body: TypedBody | BodyResult,
        around: Surroundings,
        targets: Targets,
        constants: mut<Arena<Constant>>,
        reports: mut<Reports>,
    ) {
        this.around = around;
        this.indices = new PairIndex();
        this.steps = new IdList<Step>();
        this.occurrences = new Occurrences();
        this.loopStatements = createList<StatementRef>();
        this.key = null;
        this.subject = null;
        this.constantKey = null;
        let builder = new Builder(around.owner);
        let locals = new Uint32Vector(0xffff_ffff);
        if (is<TypedBody>(body)) {
            for (let i: uint32 = 0; i < body.rows.locals.parameterCount(); i += 1) {
                const input = body.rows.locals.at(new Id<Local>(i));
                const role = body.rows.locals.isOmitted(new Id<Local>(i)) ? roleOmitted : roleWritten;
                locals.append(builder.input(input.type, input.content, slotName(input, role)).position + 1);
            }
        }
        const output = is<BodyResult>(body) ? body : body.result;
        this.fragment = is<BodyResult>(body);
        this.output = output;
        const kind = targets.kind(output.type);
        this.result = kind.same(kindVoid) || kind.same(kindNever) ? null : new Result(output.type, output.access);
        this.object = output.constructing ? builder.result(output.type, output.access) : null;
        this.results = new Uint32Vector(0xffff_ffff);
        this.results.append(0);
        this.naming = null;
        let captures = new PairIndex();
        for (let i: uint32 = 0; i < rowCount(around.inputs); i += 1) {
            const input = rowAt(around.inputs, i);
            const slot = builder.capture(input.type, input.content, input.name);
            captures.insert(input.region.position, 0, slot.position);
        }
        this.captures = move(captures);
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
        if (prior === null) {
            this.steps.append(step);
        } else {
            this.steps.replace(prior, step);
        }
    }

    index(element: ExpressionId): Id<Step> {
        const at = this.indices.lookup(element.position, 0);
        if (at === null) {
            throw new Error("Missing evaluated array index");
        }
        return this.steps.at(at);
    }

    admit(this: mut<Frame>, node: NodeId): boolean {
        return this.reports.admitWork(chargeBodies, 1, this.targets.span(node));
    }

    stopped(): boolean {
        return this.reports.stopped();
    }

    scope(): ScopeId {
        return rowAt(this.blocks, rowCount(this.blocks) - 1).scope;
    }
    openFinalizer(this: mut<Frame>): void {
        this.results.append(0);
    }
    closeFinalizer(this: mut<Frame>): void {
        this.results.pop();
    }

    // The slot for the value of a return that stands here.
    returning(this: mut<Frame>): SlotId | null {
        const result = this.result;
        if (result === null || this.object !== null) {
            return this.object;
        }
        const last = this.results.count() - 1;
        const known = this.results.at(last);
        if (known !== 0) {
            return new Id<Slot>(known - 1);
        }
        const slot = this.builder.result(result.type, result.content);
        this.results.replace(last, slot.position + 1);
        return slot;
    }

    newLoop(this: mut<Frame>): LoopId {
        const id = this.builder.loop();
        appendRow(this.loopStatements, this.occurrences.enclosing());
        return id;
    }

    loopStatement(loop: LoopId): StatementRef {
        return rowAt(this.loopStatements, loop.position);
    }

    retain(this: mut<Frame>, operand: ExpressionId, slot: SlotId): void {
        if (this.key !== null) {
            throw new Error("Nested switch operand");
        }
        this.key = operand;
        this.subject = slot;
    }

    retained(operand: ExpressionId): SlotId | null {
        const key = this.key;
        return key !== null && key.same(operand) ? this.subject : null;
    }

    label(this: mut<Frame>, value: ConstantId): void {
        this.constantKey = value;
    }

    release(this: mut<Frame>): ConstantId | null {
        const value = this.constantKey;
        this.key = null;
        this.subject = null;
        this.constantKey = null;
        return value;
    }

    loop(): LoopId | null {
        return rowAt(this.blocks, rowCount(this.blocks) - 1).loop;
    }

    // The loop around this number of loops.
    loopBehind(passed: uint32): LoopId {
        let inner: LoopId | null = null;
        let left = passed;
        for (let i = rowCount(this.blocks); i > 0; i -= 1) {
            const loop = rowAt(this.blocks, i - 1).loop;
            if (loop === null) {
                break;
            }
            if (inner !== null && inner.same(loop)) {
                continue;
            }
            if (left === 0) {
                return loop;
            }
            inner = loop;
            left -= 1;
        }
        throw new Error("Jump outside checked loop");
    }

    declare(this: mut<Frame>, id: LocalId, local: Local): void {
        const inner = this.scope();
        const scope = this.naming ?? inner;
        const slot =
            local.name === null
                ? this.builder.loan(local.type, local.content, inner)
                : this.builder.local(
                      local.type,
                      local.content,
                      new LocalDeclaration(
                          slotName(local, roleWritten),
                          scope,
                          local.mutable,
                          this.occurrences.enclosing(),
                      ),
                  );
        this.register(id, slot);
    }

    private register(this: mut<Frame>, id: LocalId, slot: SlotId): void {
        if (id.position < this.locals.count()) {
            throw new Error("Unexpected order of local declarations");
        }
        this.locals.extend(id.position);
        this.locals.append(slot.position + 1);
    }

    bindPart(this: mut<Frame>, id: LocalId, input: LocalId): void {
        const slot = this.slot(input);
        this.register(id, slot);
    }

    slot(local: LocalId): SlotId {
        const entry = this.locals.at(local.position);
        if (entry === 0) {
            throw new Error("Expected a local of this body with a slot");
        }
        return new Id<Slot>(entry - 1);
    }

    // From here on the name means this slot, and not the input.
    replace(this: mut<Frame>, input: LocalId, slot: SlotId): void {
        this.locals.replace(input.position, slot.position + 1);
    }

    // The names of the pattern belong to the scope that is open now. Everything else ends with the pattern.
    beginPattern(this: mut<Frame>): void {
        const outer = this.scope();
        this.beginExpression();
        this.naming = outer;
    }

    endPattern(this: mut<Frame>, origin: Origin): void {
        this.naming = null;
        this.endExpression(origin);
    }

    encloses(): boolean {
        return this.captures.count() !== 0;
    }

    captured(region: RegionId): SlotId | null {
        const slot = this.captures.lookup(region.position, 0);
        return slot === null ? null : new Id<Slot>(slot);
    }

    closure(arrow: NodeId): ClosureId {
        return this.around.numbers.at(arrow);
    }
    knownClosure(arrow: NodeId): ClosureId | null {
        return this.around.numbers.known(arrow);
    }

    beginExpression(this: mut<Frame>): void {
        const parent = this.scope();
        const scope = this.builder.scope(parent);
        const loop = this.loop();
        this.begin(scope, loop);
    }

    endExpression(this: mut<Frame>, origin: Origin): void {
        const scope = this.scope();
        const block = this.end();
        this.emit(origin, new Scope(scope, block), new ProofOnly());
    }

    // Only the acquired task or item crosses the expression boundary. If an
    // end fails before suspension, its enclosing owner still owes that value.
    endOperand(this: mut<Frame>, origin: Origin, transfer: Point, value: Taken | null): Taken | null {
        let held: Taken | null = value;
        if (is<Id<Slot>>(value)) {
            const outer = rowAt(this.blocks, rowCount(this.blocks) - 2).scope;
            const type = this.builder.rows.slots.at(value).type;
            const slot = this.builder.temporary(type, outer);
            const destination = this.builder.place(slot);
            this.emitAt(origin, new Write(destination, value, null), transfer);
            held = slot;
        }
        this.endExpression(origin);
        return held;
    }

    temporary(this: mut<Frame>, type: TypeId): SlotId {
        const scope = this.scope();
        return this.builder.temporary(type, scope);
    }

    emit(this: mut<Frame>, origin: Origin, operation: Operation, phase: Phase): OperationId {
        const point = this.builder.point(phase);
        return this.emitAt(origin, operation, point);
    }

    emitAt(this: mut<Frame>, origin: Origin, operation: Operation, point: Point): OperationId {
        const index = rowCount(this.blocks) - 1;
        return this.builder.append(editRow(this.blocks, index).operations, origin, operation, point);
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
        if (rowCount(this.blocks) !== 1) {
            throw new Error("Unfinished control blocks");
        }
        const root = this.end();
        const empty = new Builder(this.builder.rows.owner);
        const builder = move(this.builder);
        this.builder = move(empty);
        return move(builder).finish(root, this.result);
    }
}
