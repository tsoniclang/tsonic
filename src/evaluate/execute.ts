import { legacyCatchBody, legacyCatchParameter, legacyFinallyBody, legacyKind, legacyLoopBody,
    legacyLoopInitializer, legacyLoopStep, legacyLoopTest, legacyParameter, legacyParameterCount,
    legacyTryBody, formBlock, formFor, formIf, formReturn, formThrow, formTry, formWhile } from "../syntax/legacy.js";
import { chargeConstant } from "../diagnostics/dimensions.js";
import { type ExitReason, exitNormal, exitBreak, exitThrow, exitReturn, jumpExit } from "../check/control.js";
import type { BodyBuilder } from "../check/contexts.js";
import { type CaptureId } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import { Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../base/stack.js";
import type { Syntax } from "../syntax/tree.js";
import { direct, errorValue, indirect, logical, readDirect, releaseStored, storedLocation, thrownError, type CallId,
    type LanguageError, type Location, type RuntimeValue, type Stored } from "../types/value.js";
import { jumpKind } from "../check/flow-actions.js";
import type { Calls, CallStorage } from "./slots.js";

class Resume {
    readonly exit: ExitReason;
    readonly result: Stored;
    readonly jump: NodeId | null;
    readonly target: NodeId | null;

    constructor(exit: ExitReason, result: owned<Stored>, jump: NodeId | null, target: NodeId | null) {
        this.exit = exit;
        this.result = result;
        this.jump = jump;
        this.target = target;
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

export class Activation {
    readonly id: CallId;
    private control: List<Cursor>;
    private awaiting: Awaiting;
    private taken: boolean;
    private started: boolean;
    private exit: ExitReason;
    private jump: NodeId | null;
    private target: NodeId | null;
    private regions: uint32;
    private throwing: NodeId | null;
    private obligations: boolean;
    private releasedInput: uint32;
    private arrow: NodeId | null;
    release: RuntimeValue | null;
    source: NodeId | null;
    private result: Stored;
    loan: boolean;

    constructor(calls: mut<Calls>) {
        this.id = calls.enter();
        this.control = createList<Cursor>();
        this.awaiting = statementInput;
        this.taken = false;
        this.started = false;
        this.exit = exitNormal;
        this.jump = null;
        this.target = null;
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

    enterArrow(this: mut<Activation>, calls: mut<Calls>, syntax: Syntax, arrow: NodeId, captures: CaptureId | null,
        site: EvaluationSite, reports: mut<Reports>): boolean {
        calls.edit(this.id).captures = captures;
        this.arrow = arrow;
        const count = legacyParameterCount(syntax, arrow);
        this.releasedInput = count;
        return calls.edit(this.id).bindArrow(syntax, arrow, count, site, reports);
    }

    depth(): uint32 { return rowCount(this.control); }
    output(calls: Calls, builder: BodyBuilder): RuntimeValue | null { return this.failed() ? null : calls.read(builder.output.constants, this.result); }
    outputLocation(): Location | null { return storedLocation(this.result); }
    returning(): boolean { return this.awaiting.returning(); }
    throwSite(): NodeId | null { return this.throwing; }
    protected(): boolean { return this.regions !== 0 || this.obligations; }

    failed(): boolean { return this.exit.same(exitThrow); }

    private caught(this: mut<Activation>): LanguageError {
        const error = thrownError(readDirect(this.result));
        this.exit = exitNormal;
        this.result = null;
        return error;
    }

    takeFailure(this: mut<Activation>): LanguageError | null {
        if (!this.failed()) return null;
        if (this.regions !== 0 || this.release !== null) throw new Error("Unfinished error exit");
        this.obligations = false;
        return this.caught();
    }

    raise(this: mut<Activation>, error: owned<LanguageError>): void {
        this.awaiting = statementInput;
        this.result = direct(errorValue(error));
        this.throwing = null;
        this.exit = exitThrow;
    }

    receive(this: mut<Activation>, value: owned<RuntimeValue | null>, source: owned<Location | null>): void {
        if (this.awaiting.test()) {
            const test = logical(value);
            if (test === null) throw new Error("Expected checked test");
            this.taken = test;
        } else if (this.awaiting.returning()) {
            if (this.loan) {
                if (source === null) throw new Error("Missing selected return location");
                this.result = indirect(source);
            } else this.result = value === null ? null : direct(value);
            this.exit = exitReturn;
        }
        this.awaiting = statementInput;
    }

    private enter(this: mut<Activation>, syntax: Syntax, site: NodeId, origin: EvaluationSite, depth: uint32,
        reports: mut<Reports>): boolean {
        const edge = reports.induced(syntax.span(site), origin);
        if (!reports.admitOperation(edge) || !reports.admitEvaluation(edge, depth + this.depth(), 16)) return false;
        appendRow(this.control, new Cursor(site));
        return true;
    }

    private region(this: mut<Activation>, storage: mut<CallStorage>, syntax: Syntax, origin: EvaluationSite, depth: uint32, reports: mut<Reports>): boolean {
        let cursor = editLast(this.control);
        const site = cursor.site;
        if (cursor.start()) {
            this.regions += 1;
            return this.enter(syntax, legacyTryBody(syntax, site), origin, depth, reports);
        }
        if (cursor.resume === null) {
            if (cursor.protectedBody() && this.exit.same(exitThrow)) {
                const handler = legacyCatchBody(syntax, site);
                if (handler !== null) {
                    const parameter = legacyCatchParameter(syntax, site);
                    if (parameter !== null && !reports.admitEvaluationBytes(origin, 16)) return false;
                    cursor.handle();
                    const error = this.caught();
                    if (parameter !== null) storage.bind(parameter, direct(errorValue(error)));
                    return this.enter(syntax, handler, origin, depth, reports);
                }
            }
            const finalizer = legacyFinallyBody(syntax, site);
            if (finalizer !== null) {
                if (!reports.admitEvaluationBytes(origin, 24)) return false;
                cursor.resume = new Resume(this.exit, this.result, this.jump, this.target);
                this.exit = exitNormal;
                this.result = null;
                this.jump = null;
                this.target = null;
                return this.enter(syntax, finalizer, origin, depth, reports);
            }
        }
        const completed = popRow(this.control);
        this.regions -= 1;
        const saved: borrow<Resume | null> = completed.resume;
        if (saved === null) return true;
        if (this.exit.same(exitNormal)) {
            this.exit = saved.exit;
            this.result = saved.result;
            this.jump = saved.jump;
            this.target = saved.target;
        } else if (saved.exit.same(exitReturn)) {
            this.release = releaseStored(saved.result);
            if (this.release !== null) this.source = site;
        }
        return true;
    }

    private withdraw(this: mut<Activation>, storage: mut<CallStorage>, syntax: Syntax, builder: BodyBuilder, source: NodeId): void {
        this.release = storage.withdraw(syntax, builder, source);
        this.source = source;
    }

    private leave(this: mut<Activation>, storage: mut<CallStorage>, syntax: Syntax, builder: BodyBuilder, reports: mut<Reports>): boolean {
        const site = rowAt(this.control, rowCount(this.control) - 1).site;
        const kind = legacyKind(syntax, site);
        if (this.obligations && (kind.same(formBlock) || kind.same(formFor))) {
            while (true) {
                let cursor = editLast(this.control);
                const source = builder.cleanupSource(site, storage.specialization, cursor.released);
                if (source === null) break;
                if (!reports.admitWork(chargeConstant, 1, syntax.span(site))) return false;
                cursor.released += 1;
                this.withdraw(storage, syntax, builder, source);
                if (this.release !== null) return false;
            }
        }
        popRow(this.control);
        return true;
    }

    next(this: mut<Activation>, calls: mut<Calls>, syntax: Syntax, builder: BodyBuilder, body: NodeId, origin: EvaluationSite, depth: uint32,
        reports: mut<Reports>): NodeId | null {
        let storage = calls.edit(this.id);
        if (!this.started) {
            this.started = true;
            this.obligations = builder.hasReleases(body, storage.specialization);
            if (!legacyKind(syntax, body).same(formBlock)) {
                this.awaiting = returnInput;
                return body;
            }
            if (!this.enter(syntax, body, origin, depth, reports)) return null;
        }
        if (this.obligations && !legacyKind(syntax, body).same(formBlock)) {
            const arrow = this.arrow;
            if (arrow === null) throw new Error("Missing expression owner");
            while (this.releasedInput > 0) {
                if (!reports.admitWork(chargeConstant, 1, syntax.span(arrow))) return null;
                this.releasedInput -= 1;
                const parameter = legacyParameter(syntax, arrow, this.releasedInput);
                const release = builder.releaseAt(parameter, storage.specialization);
                if (release === null || !release.role.binding()) continue;
                this.withdraw(storage, syntax, builder, parameter);
                if (this.release !== null) return null;
            }
        }
        while (rowCount(this.control) !== 0) {
            const site = rowAt(this.control, rowCount(this.control) - 1).site;
            const kind = legacyKind(syntax, site);
            if (kind.same(formTry)) {
                if (!this.region(storage, syntax, origin, depth, reports) || this.release !== null) return null;
                continue;
            }
            if (!this.exit.same(exitNormal)) {
                if (this.exit.jumps()) {
                    if (this.jump === null || this.target === null) throw new Error("Missing checked jump");
                    if (site.position === this.target.position) {
                        if (this.exit.same(exitBreak) && !this.leave(storage, syntax, builder, reports)) return null;
                        this.exit = exitNormal;
                        this.jump = null;
                        this.target = null;
                        continue;
                    }
                } else if (!this.protected()) return null;
                if (!reports.admitWork(chargeConstant, 1, syntax.span(this.jump ?? site))) return null;
                if (!this.leave(storage, syntax, builder, reports)) return null;
                continue;
            }
            let cursor = editLast(this.control);
            if (kind.same(formBlock)) {
                const child = cursor.child(syntax);
                if (child === null) {
                    if (!this.leave(storage, syntax, builder, reports)) return null;
                } else if (!this.enter(syntax, child, origin, depth, reports)) return null;
                continue;
            }
            if (kind.same(formIf)) {
                if (cursor.start()) {
                    this.awaiting = testInput;
                    return syntax.child(site, 0);
                }
                popRow(this.control);
                const branch: uint32 = this.taken ? 1 : 2;
                if (syntax.childCount(site) > branch && !this.enter(syntax, syntax.child(site, branch), origin, depth, reports)) return null;
                continue;
            }
            if (kind.same(formWhile) || kind.same(formFor)) {
                if (cursor.start()) {
                    const initializer = legacyLoopInitializer(syntax, site);
                    if (initializer !== null) return initializer;
                }
                if (cursor.test()) {
                    const test = legacyLoopTest(syntax, site);
                    if (test !== null) {
                        this.awaiting = testInput;
                        return test;
                    }
                    this.taken = true;
                }
                if (cursor.body(this.taken)) {
                    if (!this.taken) {
                        if (!this.leave(storage, syntax, builder, reports)) return null;
                    } else if (!this.enter(syntax, legacyLoopBody(syntax, site), origin, depth, reports)) return null;
                    continue;
                }
                cursor.repeat();
                const step = legacyLoopStep(syntax, site);
                if (step !== null) return step;
                continue;
            }
            popRow(this.control);
            if (kind.same(formReturn)) {
                if (syntax.childCount(site) === 0) this.exit = exitReturn;
                else {
                    this.awaiting = returnInput;
                    return syntax.child(site, 0);
                }
            } else if (kind.same(formThrow)) {
                this.throwing = site;
                return syntax.child(site, 0);
            } else {
                const edge = jumpExit(kind);
                if (edge === null) return site;
                const jump = builder.action(site);
                if (jump === null || !jump.kind.same(jumpKind(edge))) throw new Error("Missing checked loop edge");
                this.exit = edge;
                this.jump = site;
                this.target = builder.output.ops.jump.get(jump).target;
            }
        }
        return null;
    }
}
