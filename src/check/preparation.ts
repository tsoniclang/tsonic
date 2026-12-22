import { legacyConstantValue, legacyDefinitionName } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeConstant } from "../diagnostics/dimensions.js";
import { issueCONST01, issueCONST02 } from "../diagnostics/codes.js";
import { type NodeList } from "../syntax/node.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import type { ChoiceArms } from "./literals.js";
import type { Instances } from "./instances.js";
import { type DeclarationId } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { type Environment } from "../types/environments.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import { PairIndex } from "../base/pair-index.js";
import type { HeaderId, HeaderInputs, HeaderTask } from "../signatures/inputs.js";
import type { Syntax } from "../syntax/tree.js";

export class Witness implements ImplicitlyCopyable {
    readonly head: NodeId;
    readonly required: DeclarationId;

    constructor(head: NodeId, required: DeclarationId) {
        this.head = head;
        this.required = required;
    }
}

export class Request implements ImplicitlyCopyable {
    readonly source: NodeId;
    readonly declaration: DeclarationId | null;
    readonly initializing: boolean;
    readonly header: HeaderId | null;
    readonly witness: Witness | null;
    readonly specialization: InstanceId | null;

    private constructor(source: NodeId, declaration: DeclarationId | null, initializing: boolean,
        header: HeaderId | null, witness: Witness | null, specialization: InstanceId | null) {
        this.source = source;
        this.declaration = declaration;
        this.initializing = initializing;
        this.header = header;
        this.witness = witness;
        this.specialization = specialization;
    }

    static demand(owner: DeclarationId, source: NodeId): Request {
        return new Request(source, owner, false, null, null, null);
    }

    static initializer(owner: DeclarationId, source: NodeId): Request {
        return new Request(source, owner, true, null, null, null);
    }

    static signature(task: HeaderId, source: NodeId): Request {
        return new Request(source, null, false, task, null, null);
    }

    static requirement(head: NodeId, required: DeclarationId, source: NodeId): Request {
        return new Request(source, null, false, null, new Witness(head, required), null);
    }

    static instance(id: InstanceId, source: NodeId): Request {
        return new Request(source, null, false, null, null, id);
    }
}

export class Initializer {
    firstBlock: NodeId | null;
    arrowEnd: uint32;
    readonly declaration: DeclarationId;
    next: uint32;

    constructor(syntax: Syntax, declaration: DeclarationId) {
        this.firstBlock = null;
        this.arrowEnd = 0;
        this.declaration = declaration;
        this.next = legacyConstantValue(syntax, syntax.definition(declaration.position)).position;
    }
}

export class Expansion {
    readonly specialization: InstanceId;
    requests: NodeList;
    counts: NodeList;
    facts: ScalarFacts | null;
    next: uint32;
    countIndex: uint32;
    cursor: uint32 | null;
    prepared: boolean;
    valid: boolean;

    constructor(specialization: InstanceId) {
        this.facts = null;
        this.next = 0;
        this.countIndex = 0;
        this.cursor = null;
        this.prepared = false;
        this.valid = true;
        this.requests = new IdList<Node>();
        this.counts = new IdList<Node>();
        this.specialization = specialization;
    }
}

export class Cursors {
    private initializers: List<Initializer> | null;
    private expansions: List<Expansion> | null;

    constructor() {
        this.initializers = null;
        this.expansions = null;
    }

    enter(this: mut<Cursors>, syntax: Syntax, request: Request): void {
        if (request.initializing) {
            if (request.declaration === null) throw new Error("Missing initializer owner");
            if (this.initializers === null) this.initializers = createList<Initializer>();
            appendRow(this.initializers, new Initializer(syntax, request.declaration));
        } else if (request.specialization !== null) {
            if (this.expansions === null) this.expansions = createList<Expansion>();
            appendRow(this.expansions, new Expansion(request.specialization));
        }
    }

    initializer(this: mut<Cursors>, id: owned<DeclarationId>): mut<Initializer> {
        if (this.initializers === null) throw new Error("Missing initializer");
        let frame = editLast(this.initializers);
        if (frame.declaration.position !== id.position) throw new Error("Crossed initializer");
        return frame;
    }

    expansion(this: mut<Cursors>, id: owned<InstanceId>): mut<Expansion> {
        if (this.expansions === null) throw new Error("Missing expansion");
        let frame = editLast(this.expansions);
        if (frame.specialization.position !== id.position) throw new Error("Crossed expansion");
        return frame;
    }

    leave(this: mut<Cursors>, request: Request, instances: mut<Instances>): void {
        if (request.initializing) {
            if (this.initializers === null || request.declaration === null
                || popRow(this.initializers).declaration.position !== request.declaration.position) throw new Error("Unclosed initializer");
        } else if (request.specialization !== null) {
            if (this.expansions === null) throw new Error("Missing expansion");
            const frame = popRow(this.expansions);
            if (frame.specialization.position !== request.specialization.position) throw new Error("Unclosed expansion");
            instances.edit(frame.specialization).finish(frame.valid);
        }
    }
}

export class Application implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly receiver: TypeId | null;
    readonly actuals: Environment | null;
    readonly signature: TypeId;
    readonly site: NodeId;
    readonly specialization: InstanceId | null;

    constructor(declaration: DeclarationId, receiver: TypeId | null, actuals: Environment | null, signature: TypeId,
        site: NodeId, specialization: InstanceId | null) {
        this.declaration = declaration;
        this.receiver = receiver;
        this.actuals = actuals;
        this.signature = signature;
        this.site = site;
        this.specialization = specialization;
    }
}

const entered: uint32 = 0;
const settled: uint32 = 1;
const followedBy: uint32 = 2;
const answered: uint32 = 3;
const typing: uint32 = 4;
const typed: uint32 = 5;

class ArrowExpectation implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly signature: TypeId;

    readonly moving: boolean;

    constructor(site: NodeId, signature: TypeId, moving: boolean) {
        this.moving = moving;
        this.site = site;
        this.signature = signature;
    }
}

class ArrowTrials {
    private answers: PairIndex | null;
    waiting: ArrowExpectation | null;

    constructor() {
        this.answers = null;
        this.waiting = null;
    }

    check(this: mut<ArrowTrials>, independent: PairIndex | null, site: NodeId, signature: TypeId, moving: boolean): boolean | null {
        const answer = (this.answers === null ? null : this.answers.lookup(site.position, signature.position))
            ?? (independent === null ? null : independent.lookup(site.position, signature.position));
        if (answer !== null) return answer !== 0;
        this.waiting = new ArrowExpectation(site, signature, moving);
        return null;
    }

    answer(this: mut<ArrowTrials>, valid: boolean, independent: boolean): ArrowExpectation | null {
        const expectation = this.waiting;
        if (expectation === null) throw new Error("Missing arrow trial");
        this.waiting = null;
        if (independent) return expectation;
        if (this.answers === null) this.answers = new PairIndex();
        this.answers.insert(expectation.site.position, expectation.signature.position, valid ? 1 : 0);
        return null;
    }
}

export class Preparation {
    private arrows: List<ArrowTrials> | null;
    private independent: PairIndex | null;
    private inspecting: boolean;
    private choices: List<ChoiceArms> | null;
    private stack: List<Request>;
    private states: PairIndex;
    private waiting: Request | null;
    private application: Application | null;

    constructor() {
        this.arrows = null;
        this.independent = null;
        this.inspecting = false;
        this.choices = null;
        this.stack = createList<Request>();
        this.states = new PairIndex();
        this.waiting = null;
        this.application = null;
    }

    settled(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.position, settled) !== null;
    }

    follow(this: mut<Preparation>, declaration: DeclarationId): void {
        const root = this.current();
        if (root !== null && !root.initializing && root.declaration !== null) this.states.insert(declaration.position, followedBy, root.declaration.position);
    }

    answered(this: mut<Preparation>, declaration: DeclarationId): void {
        this.states.insert(declaration.position, answered, 0);
    }

    private origin(target: DeclarationId): uint32 | null {
        const id = target.position;
        const root = this.states.lookup(id, answered) === null ? this.states.lookup(id, followedBy) ?? id : id;
        return this.states.lookup(root, settled) === null ? this.states.lookup(root, entered) : null;
    }

    active(target: DeclarationId): boolean { return this.origin(target) !== null; }

    checkingArrow(): boolean { return this.arrows !== null && rowCount(this.arrows) > 1; }

    beginArguments(this: mut<Preparation>): void {
        if (this.inspecting) throw new Error("Nested argument preview");
        this.inspecting = true;
    }

    endArguments(this: mut<Preparation>): void {
        if (!this.inspecting) throw new Error("Missing argument preview");
        this.choices = null;
        this.inspecting = false;
    }

    inspectingArguments(): boolean { return this.inspecting; }

    retainChoice(this: mut<Preparation>, pair: ChoiceArms): uint32 {
        if (!this.inspecting) throw new Error("Deferred choice outside argument preview");
        if (this.choices === null) this.choices = createList<ChoiceArms>();
        const index = rowCount(this.choices);
        appendRow(this.choices, pair);
        return index;
    }

    choice(index: uint32): ChoiceArms {
        if (this.choices === null) throw new Error("Missing preview choice");
        return rowAt(this.choices, index);
    }

    trial(): boolean { return this.inspecting || this.checkingArrow(); }

    checkArrow(this: mut<Preparation>, site: NodeId, signature: TypeId, moving: boolean): boolean | null {
        if (this.arrows === null) {
            this.arrows = createList<ArrowTrials>();
            appendRow(this.arrows, new ArrowTrials());
        }
        return editLast(this.arrows).check(this.independent, site, signature, moving);
    }

    waitingArrow(): boolean {
        return this.arrows !== null && rowAt(this.arrows, rowCount(this.arrows) - 1).waiting !== null;
    }

    beginTrial(this: mut<Preparation>, retry: boolean): ArrowExpectation {
        if (this.arrows === null) throw new Error("Missing arrow context");
        // A nested answer leaves the enclosing cache on top for the retry.
        if (!retry) appendRow(this.arrows, new ArrowTrials());
        const expectation = rowAt(this.arrows, rowCount(this.arrows) - 2).waiting;
        if (expectation === null) throw new Error("Missing arrow trial");
        return expectation;
    }

    answerArrow(this: mut<Preparation>, valid: boolean, independent: boolean): void {
        if (this.arrows === null || rowCount(this.arrows) < 2) throw new Error("Missing arrow trial");
        popRow(this.arrows);
        const shared = editLast(this.arrows).answer(valid, independent);
        if (shared === null) return;
        if (this.independent === null) this.independent = new PairIndex();
        this.independent.insert(shared.site.position, shared.signature.position, valid ? 1 : 0);
    }

    clearArrows(this: mut<Preparation>): void {
        this.arrows = null;
        this.independent = null;
    }

    pending(): boolean {
        return this.waiting !== null || this.application !== null || this.waitingArrow();
    }

    requireApplication(this: mut<Preparation>, application: Application): void {
        if (this.pending()) throw new Error("Unprocessed application demand");
        this.application = application;
    }

    takeApplication(this: mut<Preparation>): Application | null {
        const task = this.application;
        this.application = null;
        return task;
    }

    current(): Request | null {
        return rowCount(this.stack) === 0 ? null : rowAt(this.stack, rowCount(this.stack) - 1);
    }

    requireWitness(this: mut<Preparation>, head: NodeId, required: DeclarationId, source: NodeId): void {
        if (!this.pending()) this.waiting = Request.requirement(head, required, source);
    }

    requireHeader(this: mut<Preparation>, syntax: Syntax, inputs: HeaderInputs, declaration: DeclarationId,
        site: NodeId, reports: mut<Reports>): boolean {
        const key = inputs.forDeclaration(declaration);
        return key === null || this.requireTask(syntax, inputs.task(key), site, reports);
    }

    requireTask(this: mut<Preparation>, syntax: Syntax, task: HeaderTask, site: NodeId, reports: mut<Reports>): boolean {
        if (task.done) return true;
        if (this.pending()) return false;
        if (task.depth !== null) this.cycle(syntax, task.depth, site, false, reports, null);
        else this.waiting = Request.signature(task.id, site);
        return false;
    }

    begin(this: mut<Preparation>, syntax: Syntax, inputs: mut<HeaderInputs>, cursors: mut<Cursors>, request: Request): void {
        const depth = rowCount(this.stack);
        if (request.header !== null) inputs.edit(request.header).depth = depth;
        else if (request.declaration !== null && this.states.insert(request.declaration.position,
            request.initializing ? typing : entered, depth) !== null) {
            throw new Error("Duplicate declaration request");
        }
        cursors.enter(syntax, request);
        appendRow(this.stack, request);
    }

    typed(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.position, typed) !== null;
    }

    typing(target: DeclarationId): boolean {
        return !this.typed(target) && this.states.lookup(target.position, typing) !== null;
    }

    needType(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId,
        reports: mut<Reports>, execution: List<Span> | null): void {
        if (this.pending() || this.typed(target)) return;
        const first = this.states.lookup(target.position, typing);
        if (first === null) this.waiting = Request.initializer(target, site);
        else this.cycle(syntax, first, site, execution === null, reports, execution);
    }

    need(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId,
        reports: mut<Reports>, execution: List<Span> | null): void {
        if (this.waiting !== null || this.settled(target)) return;
        const first = this.origin(target) ?? (this.typed(target) ? null : this.states.lookup(target.position, typing));
        if (first === null) {
            this.waiting = Request.demand(target, site);
            return;
        }
        this.cycle(syntax, first, site, false, reports, execution);
    }

    private cycle(syntax: Syntax, first: uint32, site: NodeId, typeEdge: boolean, reports: mut<Reports>,
        execution: List<Span> | null): void {
        const head = rowAt(this.stack, first);
        let typeCycle = typeEdge && head.initializing;
        const root = syntax.span(head.initializing && head.declaration !== null
            ? legacyDefinitionName(syntax, syntax.definition(head.declaration.position)) : head.source);
        if (!reports.admitWork(chargeConstant, rowCount(this.stack) - first, root)) return;
        let trail = createList<Span>();
        let edge: Span | null = null;
        for (let index: uint32 = first + 1; index < rowCount(this.stack); index += 1) {
            const step = rowAt(this.stack, index);
            const caller = rowAt(this.stack, index - 1);
            if (step.initializing && step.declaration !== null && !caller.initializing && caller.declaration !== null
                && step.declaration.position === caller.declaration.position) continue;
            if (!step.initializing) typeCycle = false;
            if (edge === null) edge = syntax.span(step.source);
            else appendRow(trail, syntax.span(step.source));
        }
        if (execution !== null) {
            for (let index: uint32 = 0; index < rowCount(execution); index += 1) {
                if (edge === null) edge = rowAt(execution, index);
                else appendRow(trail, rowAt(execution, index));
            }
        }
        if (edge === null) edge = syntax.span(site);
        else appendRow(trail, syntax.span(site));
        reports.report(Finding.traced(typeCycle ? issueCONST01 : issueCONST02, root, edge, move(trail)));
    }

    advance(this: mut<Preparation>, syntax: Syntax, inputs: mut<HeaderInputs>, cursors: mut<Cursors>, instances: mut<Instances>): void {
        if (this.application !== null) return;
        const request = this.waiting;
        if (request !== null) {
            this.waiting = null;
            this.begin(syntax, inputs, cursors, request);
            return;
        }
        const finished = popRow(this.stack);
        if (finished.declaration !== null) {
            this.states.insert(finished.declaration.position, finished.initializing ? typed : settled, 0);
        } else if (finished.header !== null) {
            let task = inputs.edit(finished.header);
            task.done = true;
            task.depth = null;
        }
        cursors.leave(finished, instances);
    }
}
