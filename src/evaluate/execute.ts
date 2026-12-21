import type { CapturePlan } from "../check/environment.js";
import type { BodyBuilder } from "../check/contexts.js";
import type { InstanceId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { ChargeSite } from "../model/limits.js";
import { Error, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { aggregate, type Aggregate, type LanguageError, Location, location, type RuntimeValue,
    type SlotOwner, type Stored } from "../types/value.js";
import type { Action, Jump } from "../check/operations.js";

export class Captures implements SlotOwner {
    readonly kind: "Captures";
    readonly plan: CapturePlan;
    private slots: List<Stored>;

    constructor(plan: CapturePlan) {
        this.kind = "Captures";
        this.slots = createList<Stored>();
        this.plan = plan;
    }

    acquire(this: mut<Captures>, source: Location | RuntimeValue): void {
        const capture = this.plan.at(rowCount(this.slots));
        if (!location(source)) {
            if (capture.grant !== "Read") throw new Error("Non-reading static capture");
            appendRow(this.slots, source);
        } else if (capture.grant === "Owned") {
            const value = source.take();
            if (value === null) throw new Error("Missing moved capture");
            appendRow(this.slots, value);
        } else appendRow(this.slots, source);
    }

    address(slot: uint32): Location {
        const value = rowAt(this.slots, slot);
        return location(value) ? value : new Location(this, slot);
    }

    take(this: mut<Captures>, slot: uint32): RuntimeValue | null {
        if (this.plan.at(slot).grant !== "Owned") return null;
        const value = exchangeRow(this.slots, slot, null);
        if (location(value)) throw new Error("Indirect owned capture");
        return value;
    }

    read(slot: uint32): RuntimeValue | null {
        const value = rowAt(this.slots, slot);
        if (location(value)) throw new Error("Indirect capture");
        return value;
    }

    write(this: mut<Captures>, slot: uint32, value: Stored, retain: boolean): void {
        if (this.plan.at(slot).grant !== "Owned" || retain || location(value)) throw new Error("Invalid capture write");
        replaceRow(this.slots, slot, value);
    }
}

type Exit = "Return" | LanguageError | Jump | null;

class Resume {
    readonly exit: Exit;
    readonly result: Stored;
    readonly jump: NodeId | null;

    constructor(exit: owned<Exit>, result: owned<Stored>, jump: NodeId | null) {
        this.exit = exit;
        this.result = result;
        this.jump = jump;
    }
}

class Cursor {
    readonly site: NodeId;
    private position: uint32;
    released: uint32;
    resume: Resume | null;

    constructor(site: NodeId) {
        this.position = 0;
        this.released = 0;
        this.resume = null;
        this.site = site;
    }

    child(this: mut<Cursor>, syntax: Syntax): NodeId | null {
        if (this.position === syntax.childCount(this.site)) return null;
        const child = syntax.child(this.site, this.position);
        this.position += 1;
        return child;
    }

    start(this: mut<Cursor>): boolean {
        if (this.position !== 0) return false;
        this.position = 1;
        return true;
    }

    test(this: mut<Cursor>): boolean {
        if (this.position !== 1) return false;
        this.position = 2;
        return true;
    }

    body(this: mut<Cursor>, taken: boolean): boolean {
        if (this.position !== 2) return false;
        if (taken) this.position = 3;
        return true;
    }

    repeat(this: mut<Cursor>): void {
        if (this.position !== 3) throw new Error("Missing loop step");
        this.position = 1;
    }

    protectedBody(): boolean { return this.position === 1; }

    handle(this: mut<Cursor>): void {
        if (!this.protectedBody()) throw new Error("Invalid handler transition");
        this.position = 2;
    }
}

class Awaiting implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown statement input");
        this.code = code;
    }

    test(): boolean { return this.code === 1; }
    returning(): boolean { return this.code === 2; }
}

const statementInput = new Awaiting(0);
const testInput = new Awaiting(1);
const returnInput = new Awaiting(2);

export class Activation implements SlotOwner {
    specialization: InstanceId | null;
    captures: Captures | null;
    private control: List<Cursor>;
    private slots: List<Stored>;
    private firstParameter: uint32;
    private locals: PairIndex | null;
    private awaiting: Awaiting;
    private taken: boolean;
    private started: boolean;
    private exit: Exit;
    private jump: NodeId | null;
    private regions: uint32;
    private throwing: NodeId | null;
    private obligations: boolean;
    private releasedInput: uint32;
    private arrow: NodeId | null;
    release: RuntimeValue | null;
    source: NodeId | null;
    private result: Stored;
    loan: boolean;

    constructor() {
        this.specialization = null;
        this.captures = null;
        this.control = createList<Cursor>();
        this.slots = createList<Stored>();
        this.firstParameter = 0;
        this.locals = null;
        this.awaiting = statementInput;
        this.taken = false;
        this.started = false;
        this.exit = null;
        this.jump = null;
        this.regions = 0;
        this.throwing = null;
        this.obligations = false;
        this.releasedInput = 0;
        this.arrow = null;
        this.release = null;
        this.source = null;
        this.result = null;
        this.loan = false;
    }

    installReceiver(this: mut<Activation>, receiver: Aggregate | Location): void {
        if (rowCount(this.slots) !== 0) throw new Error("Receiver follows arguments");
        appendRow(this.slots, receiver);
        this.firstParameter = 1;
    }

    receiver(): Aggregate {
        const receiver = this.firstParameter === 0 ? null : this.read(0);
        if (receiver === null || !aggregate(receiver)) throw new Error("Missing instance receiver");
        return receiver;
    }

    argument(this: mut<Activation>, value: RuntimeValue | Location): void {
        appendRow(this.slots, value);
    }

    enterArrow(this: mut<Activation>, syntax: Syntax, arrow: NodeId, captures: Captures | null,
        site: ChargeSite, reports: mut<Reports>): boolean {
        this.captures = captures;
        this.arrow = arrow;
        const count = syntax.parameterCount(arrow);
        this.releasedInput = count;
        if (rowCount(this.slots) !== count) throw new Error("Crossed arrow arguments");
        if (count === 0) return true;
        this.locals = new PairIndex();
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!reports.admitOperation(site) || !reports.admitEvaluationBytes(site, 16)) return false;
            this.locals.insert(syntax.parameter(arrow, slot).index(), 0, slot);
        }
        return true;
    }

    private localSlot(node: NodeId): uint32 {
        const slot = this.locals === null ? null : this.locals.lookup(node.index(), 0);
        if (slot === null) throw new Error("Missing local storage");
        return slot;
    }

    private direct(action: Action): uint32 {
        if ((action.kind === "Receiver" || action.kind === "ReceiverCopy") && this.firstParameter !== 0) return 0;
        if (action.kind === "LocalRead" || action.kind === "LocalPlace" || action.kind === "LocalCopy") return this.localSlot(action.local);
        if (action.kind === "ParameterRead" || action.kind === "ParameterPlace" || action.kind === "ParameterCopy") return this.firstParameter + action.parameter;
        throw new Error("Expected direct place");
    }

    consume(this: mut<Activation>, action: Action): RuntimeValue | null {
        const slot = this.direct(action);
        return this.take(slot);
    }

    take(this: mut<Activation>, slot: uint32): RuntimeValue | null {
        const value = exchangeRow(this.slots, slot, null);
        if (location(value)) throw new Error("Cannot take borrowed storage");
        return value;
    }

    address(action: Action): Location {
        const slot = this.direct(action);
        const value = rowAt(this.slots, slot);
        if (value === null) throw new Error("Borrow of uninitialized place");
        return location(value) ? value : new Location(this, slot);
    }

    read(slot: uint32): RuntimeValue | null {
        const value = rowAt(this.slots, slot);
        return location(value) ? value.read() : value;
    }

    write(this: mut<Activation>, slot: uint32, value: Stored, retain: boolean): void {
        if (retain || location(value)) throw new Error("Field initialization in activation");
        let target = editRow(this.slots, slot);
        if (location(target)) target.write(value, false);
        else replaceRow(this.slots, slot, value);
    }

    parameter(slot: uint32): RuntimeValue {
        const value = this.read(this.firstParameter + slot);
        if (value === null) throw new Error("Uninitialized argument");
        return value;
    }

    replace(this: mut<Activation>, slot: uint32, value: RuntimeValue): void {
        this.write(this.firstParameter + slot, value, false);
    }

    bind(this: mut<Activation>, node: NodeId, value: Stored): void {
        if (this.locals === null) this.locals = new PairIndex();
        const previous = this.locals.insert(node.index(), 0, rowCount(this.slots));
        if (previous === null) appendRow(this.slots, value);
        else replaceRow(this.slots, previous, value);
    }

    assign(this: mut<Activation>, node: NodeId, value: RuntimeValue): void {
        this.write(this.localSlot(node), value, false);
    }

    prior(action: Action): RuntimeValue | null {
        if (action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite") {
            const slot = this.locals === null ? null : this.locals.lookup(action.local.index(), 0);
            return slot === null ? null : this.read(slot);
        }
        if (action.kind === "ParameterPlace" || action.kind === "LocalPlace") return this.read(this.direct(action));
        if (action.kind === "ReplaceParameter" || action.kind === "ConditionalParameterWrite") {
            return this.read(this.firstParameter + action.parameter);
        }
        throw new Error("Missing replaced owner");
    }

    local(node: NodeId): RuntimeValue {
        const value = this.read(this.localSlot(node));
        if (value === null) throw new Error("Uninitialized local");
        return value;
    }

    depth(): uint32 { return rowCount(this.control); }
    output(): RuntimeValue | null { return location(this.result) ? this.result.read() : this.result; }
    outputLocation(): Location | null { return location(this.result) ? this.result : null; }
    returning(): boolean { return this.awaiting.returning(); }
    throwSite(): NodeId | null { return this.throwing; }
    protected(): boolean { return this.regions !== 0 || this.obligations; }

    failed(): boolean {
        return this.exit !== "Return" && this.exit !== null && this.exit.kind === "Error";
    }

    takeFailure(this: mut<Activation>): LanguageError | null {
        if (this.exit === null || this.exit === "Return" || this.exit.kind !== "Error") return null;
        if (this.regions !== 0 || this.release !== null) throw new Error("Unfinished error exit");
        const error = this.exit;
        this.exit = null;
        this.obligations = false;
        return error;
    }

    raise(this: mut<Activation>, error: owned<LanguageError>): void {
        this.awaiting = statementInput;
        this.result = null;
        this.throwing = null;
        this.exit = error;
    }

    receive(this: mut<Activation>, value: RuntimeValue | null, source: Location | null): void {
        if (this.awaiting.test()) {
            if (value !== true && value !== false) throw new Error("Expected checked test");
            this.taken = value;
        } else if (this.awaiting.returning()) {
            if (this.loan && source === null) throw new Error("Missing selected return location");
            this.exit = "Return";
            this.result = this.loan ? source : value;
        }
        this.awaiting = statementInput;
    }

    private enter(this: mut<Activation>, syntax: Syntax, site: NodeId, origin: ChargeSite, depth: uint32,
        reports: mut<Reports>): boolean {
        const span = syntax.span(site);
        const edge = new ChargeSite(span.key(), span, "constant", origin);
        if (!reports.admitOperation(edge) || !reports.admitEvaluation(edge, depth + this.depth(), true, 16)) return false;
        appendRow(this.control, new Cursor(site));
        return true;
    }

    private region(this: mut<Activation>, syntax: Syntax, origin: ChargeSite, depth: uint32, reports: mut<Reports>): boolean {
        let cursor = editLast(this.control);
        const site = cursor.site;
        if (cursor.start()) {
            this.regions += 1;
            return this.enter(syntax, syntax.tryBody(site), origin, depth, reports);
        }
        if (cursor.resume === null) {
            if (cursor.protectedBody() && this.exit !== null && this.exit !== "Return" && this.exit.kind === "Error") {
                const handler = syntax.catchBody(site);
                if (handler !== null) {
                    const parameter = syntax.catchParameter(site);
                    if (parameter !== null && !reports.admitEvaluationBytes(origin, 16)) return false;
                    const error = this.exit;
                    this.exit = null;
                    cursor.handle();
                    if (parameter !== null) this.bind(parameter, error);
                    return this.enter(syntax, handler, origin, depth, reports);
                }
            }
            const finalizer = syntax.finallyBody(site);
            if (finalizer !== null) {
                if (!reports.admitEvaluationBytes(origin, 24)) return false;
                cursor.resume = new Resume(this.exit, this.result, this.jump);
                this.exit = null;
                this.result = null;
                this.jump = null;
                return this.enter(syntax, finalizer, origin, depth, reports);
            }
        }
        const completed = popRow(this.control);
        this.regions -= 1;
        const saved = completed.resume;
        if (saved === null) return true;
        if (this.exit === null) {
            this.exit = saved.exit;
            this.result = saved.result;
            this.jump = saved.jump;
        } else if (saved.result !== null && !location(saved.result)) {
            this.release = saved.result;
            this.source = site;
        }
        return true;
    }

    private withdraw(this: mut<Activation>, syntax: Syntax, builder: BodyBuilder, source: NodeId): void {
        const kind = syntax.kind(source);
        let slot: uint32;
        if (kind === "Method") slot = 0;
        else if (kind === "Parameter") {
            const parameter = builder.formalSlot(source);
            if (parameter === null) throw new Error("Missing cleanup parameter");
            slot = this.firstParameter + parameter;
        } else {
            const index = this.locals === null ? null : this.locals.lookup(source.index(), 0);
            if (index === null) return;
            slot = index;
        }
        const value = this.take(slot);
        this.source = source;
        this.release = value;
    }

    private leave(this: mut<Activation>, syntax: Syntax, builder: BodyBuilder, reports: mut<Reports>): boolean {
        const site = rowAt(this.control, rowCount(this.control) - 1).site;
        const kind = syntax.kind(site);
        if (this.obligations && (kind === "Block" || kind === "For")) {
            while (true) {
                let cursor = editLast(this.control);
                const source = builder.cleanupSource(site, this.specialization, cursor.released);
                if (source === null) break;
                if (!reports.admitWork("constant", 1, syntax.span(site))) return false;
                cursor.released += 1;
                this.withdraw(syntax, builder, source);
                if (this.release !== null) return false;
            }
        }
        popRow(this.control);
        return true;
    }

    next(this: mut<Activation>, syntax: Syntax, builder: BodyBuilder, body: NodeId, origin: ChargeSite, depth: uint32,
        reports: mut<Reports>): NodeId | null {
        if (!this.started) {
            this.started = true;
            this.obligations = builder.hasReleases(body, this.specialization);
            if (syntax.kind(body) !== "Block") {
                this.awaiting = returnInput;
                return body;
            }
            if (!this.enter(syntax, body, origin, depth, reports)) return null;
        }
        if (this.obligations && syntax.kind(body) !== "Block") {
            const arrow = this.arrow;
            if (arrow === null) throw new Error("Missing expression owner");
            while (this.releasedInput > 0) {
                if (!reports.admitWork("constant", 1, syntax.span(arrow))) return null;
                this.releasedInput -= 1;
                const parameter = syntax.parameter(arrow, this.releasedInput);
                const release = builder.releaseAt(parameter, this.specialization);
                if (release === null || release.role !== "Binding") continue;
                this.withdraw(syntax, builder, parameter);
                if (this.release !== null) return null;
            }
        }
        while (rowCount(this.control) !== 0) {
            const site = rowAt(this.control, rowCount(this.control) - 1).site;
            const kind = syntax.kind(site);
            if (kind === "Try") {
                if (!this.region(syntax, origin, depth, reports) || this.release !== null) return null;
                continue;
            }
            if (this.exit !== null) {
                if (this.exit === "Return" || this.exit.kind === "Error") {
                    if (!this.protected()) return null;
                } else {
                    if (site.index() === this.exit.target.index()) {
                        if (this.exit.kind === "Break" && !this.leave(syntax, builder, reports)) return null;
                        this.exit = null;
                        this.jump = null;
                        continue;
                    }
                    if (this.jump === null) throw new Error("Missing checked jump");
                }
                if (!reports.admitWork("constant", 1, syntax.span(this.jump ?? site))) return null;
                if (!this.leave(syntax, builder, reports)) return null;
                continue;
            }
            let cursor = editLast(this.control);
            if (kind === "Block") {
                const child = cursor.child(syntax);
                if (child === null) {
                    if (!this.leave(syntax, builder, reports)) return null;
                } else if (!this.enter(syntax, child, origin, depth, reports)) return null;
                continue;
            }
            if (kind === "If") {
                if (cursor.start()) {
                    this.awaiting = testInput;
                    return syntax.child(site, 0);
                }
                popRow(this.control);
                const branch = this.taken ? 1 : 2;
                if (syntax.childCount(site) > branch && !this.enter(syntax, syntax.child(site, branch), origin, depth, reports)) return null;
                continue;
            }
            if (kind === "While" || kind === "For") {
                if (cursor.start()) {
                    const initializer = syntax.loopInitializer(site);
                    if (initializer !== null) return initializer;
                }
                if (cursor.test()) {
                    const test = syntax.loopTest(site);
                    if (test !== null) {
                        this.awaiting = testInput;
                        return test;
                    }
                    this.taken = true;
                }
                if (cursor.body(this.taken)) {
                    if (!this.taken) {
                        if (!this.leave(syntax, builder, reports)) return null;
                    } else if (!this.enter(syntax, syntax.loopBody(site), origin, depth, reports)) return null;
                    continue;
                }
                cursor.repeat();
                const step = syntax.loopStep(site);
                if (step !== null) return step;
                continue;
            }
            popRow(this.control);
            if (kind === "Return") {
                if (syntax.childCount(site) === 0) this.exit = "Return";
                else {
                    this.awaiting = returnInput;
                    return syntax.child(site, 0);
                }
            } else if (kind === "Throw") {
                this.throwing = site;
                return syntax.child(site, 0);
            } else if (kind === "Continue" || kind === "Break") {
                const jump = builder.action(site);
                if ((jump === null || jump.kind !== kind)) throw new Error("Missing checked loop edge");
                this.exit = jump;
                this.jump = site;
            } else return site;
        }
        return null;
    }
}
