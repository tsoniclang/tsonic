import { NodeList } from "../model/id-lists.js";
import type { ScalarFacts } from "../evaluate/constants.js";
import type { Instances } from "./instances.js";
import type { DeclarationId, InstanceId, NodeId, TypeId } from "../model/ids.js";
import type { TypeList } from "../types/formation.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Contract } from "../signatures/contracts.js";
import type { HeaderId, HeaderInputs, HeaderTask } from "../signatures/inputs.js";
import type { Syntax } from "../syntax/tree.js";

export class Demand {
    readonly kind: "Demand";
    readonly declaration: DeclarationId;
    readonly source: NodeId;

    constructor(declaration: DeclarationId, source: NodeId) {
        this.kind = "Demand";
        this.declaration = declaration;
        this.source = source;
    }
}

export class Witness {
    readonly kind: "Witness";
    readonly contract: Contract;
    readonly required: DeclarationId;
    readonly source: NodeId;

    constructor(contract: Contract, required: DeclarationId, source: NodeId) {
        this.kind = "Witness";
        this.contract = contract;
        this.required = required;
        this.source = source;
    }
}

class Header {
    readonly kind: "Header";
    readonly task: HeaderId;
    readonly source: NodeId;

    constructor(task: HeaderId, source: NodeId) {
        this.kind = "Header";
        this.task = task;
        this.source = source;
    }
}

export class Initializer {
    readonly kind: "Initializer";
    firstBlock: NodeId | null;
    arrowEnd: uint32;
    readonly declaration: DeclarationId;
    readonly source: NodeId;
    next: uint32;

    constructor(syntax: Syntax, declaration: DeclarationId, source: NodeId) {
        this.kind = "Initializer";
        this.firstBlock = null;
        this.arrowEnd = 0;
        this.declaration = declaration;
        this.source = source;
        this.next = syntax.constantValue(syntax.definition(declaration.index())).index();
    }
}

export class Expansion {
    readonly kind: "Expansion";
    readonly specialization: InstanceId;
    readonly source: NodeId;
    requests: NodeList;
    counts: NodeList;
    facts: ScalarFacts | null;
    next: uint32;
    countIndex: uint32;
    cursor: uint32 | null;
    prepared: boolean;
    valid: boolean;

    constructor(specialization: InstanceId, source: NodeId) {
        this.kind = "Expansion";
        this.facts = null;
        this.next = 0;
        this.countIndex = 0;
        this.cursor = null;
        this.prepared = false;
        this.valid = true;
        this.requests = new NodeList();
        this.counts = new NodeList();
        this.specialization = specialization;
        this.source = source;
    }
}

export class Application {
    readonly declaration: DeclarationId;
    readonly receiver: TypeId | null;
    readonly actuals: TypeList | null;
    readonly signature: TypeId;
    readonly site: NodeId;
    readonly specialization: InstanceId | null;

    constructor(declaration: DeclarationId, receiver: TypeId | null, actuals: TypeList | null, signature: TypeId,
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

type Request = Demand | Initializer | Header | Witness;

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

export class ArrowTrials {
    readonly nested: boolean;
    private answers: PairIndex | null;
    waiting: ArrowExpectation | null;

    constructor(nested: boolean) {
        this.answers = null;
        this.waiting = null;
        this.nested = nested;
    }

    check(this: mut<ArrowTrials>, independent: PairIndex | null, site: NodeId, signature: TypeId, moving: boolean): boolean | null {
        const answer = (this.answers === null ? null : this.answers.lookup(site.index(), signature.index()))
            ?? (independent === null ? null : independent.lookup(site.index(), signature.index()));
        if (answer !== null) return answer !== 0;
        this.waiting = new ArrowExpectation(site, signature, moving);
        return null;
    }

    answer(this: mut<ArrowTrials>, valid: boolean, independent: mut<PairIndex> | null): void {
        const expectation = this.waiting;
        if (expectation === null) throw new Error("Missing arrow trial");
        if (independent !== null) independent.insert(expectation.site.index(), expectation.signature.index(), valid ? 1 : 0);
        else {
            if (this.answers === null) this.answers = new PairIndex();
            this.answers.insert(expectation.site.index(), expectation.signature.index(), valid ? 1 : 0);
        }
        this.waiting = null;
    }
}

export class Preparation {
    private arrows: ArrowTrials | null;
    private independent: PairIndex | null;
    inspectingArguments: boolean;
    private stack: List<Request | Expansion>;
    private readonly states: PairIndex;
    private waiting: Request | null;
    private application: Application | null;

    constructor() {
        this.arrows = null;
        this.independent = null;
        this.inspectingArguments = false;
        this.stack = createList<Request | Expansion>();
        this.states = new PairIndex();
        this.waiting = null;
        this.application = null;
    }

    settled(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), settled) !== null;
    }

    follow(this: mut<Preparation>, declaration: DeclarationId): void {
        const root = this.current();
        if (root !== null && root.kind === "Demand") this.states.insert(declaration.index(), followedBy, root.declaration.index());
    }

    answered(this: mut<Preparation>, declaration: DeclarationId): void {
        this.states.insert(declaration.index(), answered, 0);
    }

    private origin(target: DeclarationId): uint32 | null {
        const id = target.index();
        const root = this.states.lookup(id, answered) === null ? this.states.lookup(id, followedBy) ?? id : id;
        return this.states.lookup(root, settled) === null ? this.states.lookup(root, entered) : null;
    }

    active(target: DeclarationId): boolean { return this.origin(target) !== null; }

    checkingArrow(): boolean { return this.arrows !== null && this.arrows.nested; }

    trial(): boolean { return this.inspectingArguments || this.checkingArrow(); }

    checkArrow(this: mut<Preparation>, site: NodeId, signature: TypeId, moving: boolean): boolean | null {
        if (this.arrows === null) this.arrows = new ArrowTrials(false);
        return this.arrows.check(this.independent, site, signature, moving);
    }

    waitingArrow(): boolean { return this.arrows !== null && this.arrows.waiting !== null; }

    takeArrows(this: mut<Preparation>): ArrowTrials {
        if (this.arrows === null) throw new Error("Missing arrow context");
        const context = this.arrows;
        this.arrows = null;
        return context;
    }

    resumeArrows(this: mut<Preparation>, context: owned<ArrowTrials>): void {
        this.arrows = context;
    }

    answerArrow(this: mut<Preparation>, parent: owned<ArrowTrials>, valid: boolean, independent: boolean): void {
        this.arrows = parent;
        if (independent && this.independent === null) this.independent = new PairIndex();
        this.arrows.answer(valid, independent ? this.independent : null);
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

    expand(this: mut<Preparation>, expansion: Expansion): void { appendRow(this.stack, expansion); }

    current(): Request | Expansion | null {
        return rowCount(this.stack) === 0 ? null : rowAt(this.stack, rowCount(this.stack) - 1);
    }

    requireWitness(this: mut<Preparation>, contract: Contract, required: DeclarationId, source: NodeId): void {
        if (!this.pending()) this.waiting = new Witness(contract, required, source);
    }

    requireHeader(this: mut<Preparation>, syntax: Syntax, task: HeaderTask | null, site: NodeId, reports: mut<Reports>): boolean {
        if (task === null || task.done) return true;
        if (this.pending()) return false;
        if (task.depth !== null) this.cycle(syntax, task.depth, site, false, reports, null);
        else this.waiting = new Header(task.id, site);
        return false;
    }

    begin(this: mut<Preparation>, inputs: mut<HeaderInputs>, request: owned<Request>): void {
        if (request.kind === "Header") inputs.edit(request.task).depth = rowCount(this.stack);
        else if (request.kind !== "Witness" && this.states.insert(request.declaration.index(),
            request.kind === "Demand" ? entered : typing, rowCount(this.stack)) !== null) {
            throw new Error("Duplicate declaration request");
        }
        appendRow(this.stack, request);
    }

    typed(declaration: DeclarationId): boolean {
        return this.states.lookup(declaration.index(), typed) !== null;
    }

    typing(target: DeclarationId): boolean {
        return !this.typed(target) && this.states.lookup(target.index(), typing) !== null;
    }

    needType(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId,
        reports: mut<Reports>, execution: List<Span> | null): void {
        if (this.pending() || this.typed(target)) return;
        const first = this.states.lookup(target.index(), typing);
        if (first === null) this.waiting = new Initializer(syntax, target, site);
        else this.cycle(syntax, first, site, execution === null, reports, execution);
    }

    need(this: mut<Preparation>, syntax: Syntax, target: DeclarationId, site: NodeId,
        reports: mut<Reports>, execution: List<Span> | null): void {
        if (this.waiting !== null || this.settled(target)) return;
        const first = this.origin(target) ?? (this.typed(target) ? null : this.states.lookup(target.index(), typing));
        if (first === null) {
            this.waiting = new Demand(target, site);
            return;
        }
        this.cycle(syntax, first, site, false, reports, execution);
    }

    private cycle(syntax: Syntax, first: uint32, site: NodeId, typeEdge: boolean, reports: mut<Reports>,
        execution: List<Span> | null): void {
        const head = rowAt(this.stack, first);
        let typeCycle = typeEdge && head.kind === "Initializer";
        const root = syntax.span(head.kind === "Initializer"
            ? syntax.definitionName(syntax.definition(head.declaration.index())) : head.source);
        if (!reports.admitWork("constant", rowCount(this.stack) - first, root)) return;
        let trail = createList<Span>();
        let edge: Span | null = null;
        for (let index: uint32 = first + 1; index < rowCount(this.stack); index += 1) {
            const step = rowAt(this.stack, index);
            const caller = rowAt(this.stack, index - 1);
            if (step.kind === "Initializer" && caller.kind === "Demand"
                && step.declaration.index() === caller.declaration.index()) continue;
            if (step.kind !== "Initializer") typeCycle = false;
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
        reports.report(Finding.constant(typeCycle ? "CONST01" : "CONST02", root, edge, trail, null));
    }

    advance(this: mut<Preparation>, inputs: mut<HeaderInputs>, instances: mut<Instances>): void {
        if (this.application !== null) return;
        if (this.waiting === null) {
            const finished = popRow(this.stack);
            if (finished.kind === "Demand") this.states.insert(finished.declaration.index(), settled, 0);
            else if (finished.kind === "Initializer") this.states.insert(finished.declaration.index(), typed, 0);
            else if (finished.kind === "Header") {
                let task = inputs.edit(finished.task);
                task.done = true;
                task.depth = null;
            } else if (finished.kind === "Expansion") instances.edit(finished.specialization).finish(finished.valid);
        } else {
            const request = this.waiting;
            this.waiting = null;
            this.begin(inputs, request);
        }
    }
}
