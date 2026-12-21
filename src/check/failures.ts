import { NodeList } from "../model/id-lists.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { NodeId } from "../model/ids.js";
import type { Headers } from "../signatures/headers.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Span } from "../model/span.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { compareWide, negateWide, signedWide, wideInteger, wideWord } from "../platform/wide.js";
import { numeric } from "../types/formation.js";
import { signedInteger, widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./operations.js";

type Effect = "Invocation" | "Failure" | "Scalar" | null;

function effect(syntax: Syntax, headers: Headers, action: Action): Effect {
    if (action.kind === "Throw") return "Failure";
    if (action.kind === "Construct") return action.initializer === null ? null : "Invocation";
    if (action.kind === "OperatorCall" || action.kind === "OperatorUpdate") return "Invocation";
    if (action.kind === "ResourceCall") return action.target.operation === "Lock" ? "Failure" : null;
    if (action.kind === "ExternalCall") return headers.external.selected(syntax, action.target.declaration).failure() === "Never" ? null : "Failure";
    if (action.kind === "Await") return "Failure";
    if (action.kind === "SourceCall") {
        return syntax.functionKind(syntax.definition(action.target.declaration.index())) === "Ordinary"
            ? "Invocation" : null;
    }
    if (action.kind === "MethodCall") return "Invocation";
    if (action.kind === "IndexRead" || action.kind === "IndexCopy" || action.kind === "IndexPlace") {
        return action.dynamic() ? "Failure" : null;
    }
    if (action.kind === "ValueCall") return "Invocation";
    if (action.kind === "Convert") return action.policy === "Checked" || action.target.rule === "TruncateOrFault" ? "Scalar" : null;
    if (action.kind === "Arithmetic" || action.kind === "Compound") {
        if (action.policy === "IEEE") return null;
        return action.policy === "Checked" || shift(action.operator)
            || action.operator === "Divide" || action.operator === "Remainder" ? "Scalar" : null;
    }
    return null;
}

export function invokedDefinition(syntax: Syntax, builder: BodyBuilder, call: NodeId, action: Action,
    reports: mut<Reports>): NodeId | "Dynamic" | null {
    if (action.kind === "Construct") return action.initializer === null ? null : syntax.definition(action.initializer.declaration.index());
    if (action.kind === "OperatorCall" || action.kind === "OperatorUpdate") return syntax.definition(action.declaration.index());
    if (action.kind === "MethodCall") {
        const target = syntax.definition(action.target.declaration.index());
        return syntax.kind(target) === "Requirement" ? "Dynamic" : target;
    }
    if (action.kind === "ExternalCall" || action.kind === "SourceCall") return syntax.definition(action.target.declaration.index());
    if (action.kind === "ValueCall") return callableSource(syntax, builder, syntax.child(call, 0), reports);
    return null;
}

export function selectedInvocation(syntax: Syntax, builder: BodyBuilder, call: NodeId, action: Action,
    reports: mut<Reports>): NodeId | "Dynamic" | null {
    const source = invokedDefinition(syntax, builder, call, action, reports);
    if (source === null || source === "Dynamic") return source;
    const kind = syntax.kind(source);
    if (kind === "ExternalFunction") return source;
    return kind === "Arrow" ? syntax.arrowBody(source) : syntax.body(source);
}

export function callableSource(syntax: Syntax, builder: BodyBuilder, expression: NodeId,
    reports: mut<Reports>): NodeId | "Dynamic" | null {
    let node = syntax.ungroup(expression);
    while (true) {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return null;
        const action = builder.action(node);
        if (action !== null && (action.kind === "ExternalValue" || action.kind === "FunctionValue")) return syntax.definition(action.declaration.index());
        if (action !== null && action.kind === "Closure") return node;
        if (action !== null && (action.kind === "ExplicitMove" || action.kind === "MoveClosure" || action.kind === "ExplicitCopy")) {
            node = syntax.ungroup(syntax.argument(node, 0));
            continue;
        }
        if ((action === null || (action.kind !== "LocalRead" && action.kind !== "LocalCopy")) || syntax.kind(action.local) !== "Const") return "Dynamic";
        const source = syntax.child(action.local, syntax.childCount(action.local) - 1);
        if (syntax.subtreeEnd(source) > node.index()) throw new Error("Unbound callable initializer");
        node = syntax.ungroup(source);
    }
}

class Summary {
    readonly body: NodeId;
    callers: List<Summary>;
    failing: boolean;

    constructor(body: NodeId) {
        this.callers = createList<Summary>();
        this.failing = false;
        this.body = body;
    }
}

type Risk = "Hole" | "Capture" | "Disposal" | "Drop" | "Loan";

class Boundary {
    readonly node: NodeId;
    readonly origin: Span;

    readonly reason: Risk;

    constructor(node: NodeId, origin: Span, reason: Risk) {
        this.reason = reason;
        this.node = node;
        this.origin = origin;
    }
}

class Pending {
    readonly boundary: Boundary;
    readonly target: Summary | null;

    constructor(boundary: Boundary, target: Summary | null) {
        this.boundary = boundary;
        this.target = target;
    }
}

class FailureGraph {
    private positions: PairIndex;
    private reached: List<Summary>;
    private failures: List<Summary>;
    private pending: List<Pending>;
    private facts: ScalarFacts;

    constructor() {
        this.positions = new PairIndex();
        this.reached = createList<Summary>();
        this.failures = createList<Summary>();
        this.pending = createList<Pending>();
        this.facts = new ScalarFacts("Body", null);
    }

    private summary(this: mut<FailureGraph>, id: NodeId): mut<Summary> {
        const next = rowCount(this.reached);
        const existing = this.positions.insert(id.index(), 0, next);
        if (existing === null) appendRow(this.reached, new Summary(id));
        return editRow(this.reached, existing ?? next);
    }

    private fail(this: mut<FailureGraph>, summary: mut<Summary>): void {
        if (summary.failing) return;
        summary.failing = true;
        appendRow(this.failures, summary);
    }

    private resolve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, headers: Headers, node: NodeId,
        action: Action, reports: mut<Reports>): Summary | "Failure" | null {
        const target = effect(syntax, headers, action);
        if (target === null || target === "Failure") return target;
        if (target === "Invocation") {
            const source = invokedDefinition(syntax, builder, node, action, reports);
            if (source === null) return null;
            if (source === "Dynamic") return "Failure";
            const kind = syntax.kind(source);
            if (kind === "ExternalFunction") {
                const position = headers.external.position(source);
                return position !== null && headers.external.at(syntax, source, position).failure() === "Never" ? null : "Failure";
            }
            if (kind === "Arrow") return this.summary(syntax.arrowBody(source));
            return syntax.functionKind(source) === "Ordinary" ? this.summary(syntax.body(source)) : null;
        }
        const types = headers.types();
        if (action.kind === "Convert" && action.policy === "Checked") {
            const from = numeric(types.kind(types.parameterType(action.target.type, 0)));
            if (from === null) throw new Error("Missing integer conversion source");
            const to = action.target.scalar.domain;
            if (signedInteger(from) === signedInteger(to) ? widthOf(from) <= widthOf(to)
                : signedInteger(to) && widthOf(from) < widthOf(to)) return null;
        }
        if (action.kind === "Arithmetic" || action.kind === "Compound") {
            if (shift(action.operator) || action.operator === "Divide" || action.operator === "Remainder") {
                const operand = this.facts.query(syntax, builder, types, syntax.child(node, 1), reports, "Operand");
                if (operand === null) return null;
                if (operand === "Dynamic" || operand === "Fault") return "Failure";
                if (operand === true || operand === false || operand === "Absence" || operand.kind !== "Number") {
                    throw new Error("Expected integer operand");
                }
                const zero = operand.bits.low === 0 && operand.bits.high === 0;
                if (shift(action.operator)) {
                    if (action.operator === "ShiftRight" || action.policy !== "Checked" || zero) return null;
                } else {
                    if (zero) return "Failure";
                    if (action.operator === "Remainder" || action.policy !== "Checked" || !signedInteger(action.domain)) return null;
                    const divisor = signedWide(wideInteger(operand.bits), widthOf(action.domain));
                    if (compareWide(divisor, negateWide(wideWord(1))) !== 0) return null;
                }
            }
            if (action.kind === "Compound") return "Failure";
        }
        const result = this.facts.query(syntax, builder, types, node, reports, "Operand");
        return result === "Dynamic" || result === "Fault" ? "Failure" : null;
    }

    solve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, headers: Headers, obligations: List<Boundary>,
        skipped: PairIndex, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(obligations); index += 1) {
            const boundary = rowAt(obligations, index);
            if (boundary.reason === "Drop") {
                appendRow(this.pending, new Pending(boundary, this.summary(boundary.node)));
                continue;
            }
            const action = builder.action(boundary.node);
            if (action === null) throw new Error("Missing selected boundary");
            const target = this.resolve(syntax, builder, headers, boundary.node, action, reports);
            if (reports.stopped()) return false;
            if (target !== null) appendRow(this.pending, new Pending(boundary, target === "Failure" ? null : target));
        }
        for (let index: uint32 = 0; index < rowCount(this.reached); index += 1) {
            let caller = editRow(this.reached, index);
            const block = caller.body;
            const end = syntax.subtreeEnd(block);
            if (!reports.admitWork("flow", end - block.index(), syntax.span(block))) return false;
            for (let position = block.index(); position < end; position += 1) {
                const node = new NodeId(position);
                const action = builder.action(node);
                if (action !== null && action.kind === "Try") {
                    if (syntax.catchBody(node) !== null) position = syntax.subtreeEnd(syntax.tryBody(node)) - 1;
                    const finalizer = syntax.finallyBody(node);
                    if (finalizer !== null && !action.resumes) position = action.finalizes
                        ? finalizer.index() - 1 : syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action !== null && action.kind === "Closure") {
                    position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action === null || skipped.lookup(position, 0) !== null) continue;
                const target = this.resolve(syntax, builder, headers, node, action, reports);
                if (reports.stopped()) return false;
                if (target === "Failure") {
                    this.fail(caller);
                    break;
                }
                if (target !== null) appendRow(target.callers, caller);
            }
        }
        for (let index: uint32 = 0; index < rowCount(this.failures); index += 1) {
            const summary = rowAt(this.failures, index);
            const callers = summary.callers;
            if (!reports.admitWork("flow", rowCount(callers), syntax.span(summary.body))) return false;
            for (let slot: uint32 = 0; slot < rowCount(callers); slot += 1) this.fail(editRow(callers, slot));
        }
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const item = rowAt(this.pending, index);
            if (item.target !== null && !item.target.failing) continue;
            const site = syntax.span(item.boundary.node);
            const issue = item.boundary.reason === "Hole" ? Finding.access("MOVE02", site, item.boundary.origin)
                : item.boundary.reason === "Capture" ? Finding.access("ARROW02", site, item.boundary.origin)
                : item.boundary.reason === "Loan" ? Finding.access("LOAN02", site, item.boundary.origin)
                : Finding.release(item.boundary.reason === "Drop" ? "DROP03" : "FINISH02", site, item.boundary.origin);
            if (!reports.report(issue)) return false;
        }
        return true;
    }
}

export function failureEdge(syntax: Syntax, headers: Headers, action: Action): boolean { return effect(syntax, headers, action) !== null; }

export class FailureChecks {
    private excluded: NodeList;

    constructor() {
        this.exclusions = null;
        this.obligations = createList<Boundary>();
        this.excluded = new NodeList();
    }
    private exclusions: PairIndex | null;

    inactive(this: mut<FailureChecks>, site: Span, reports: mut<Reports>): PairIndex | null {
        if (this.exclusions !== null) return this.exclusions;
        if (!reports.admitWork("flow", this.excluded.count(), site)) return null;
        const result = new PairIndex();
        for (let index: uint32 = 0; index < this.excluded.count(); index += 1) {
            result.insert(this.excluded.at(index).index(), 0, 0);
        }
        this.exclusions = result;
        return result;
    }
    private obligations: List<Boundary>;

    skips(): uint32 { return this.excluded.count(); }
    count(): uint32 { return rowCount(this.obligations); }

    rewind(this: mut<FailureChecks>, skipped: uint32, count: uint32): void {
        this.excluded.truncate(skipped);
        while (rowCount(this.obligations) > count) popRow(this.obligations);
    }

    protect(this: mut<FailureChecks>, syntax: Syntax, node: NodeId, origin: Span, reason: Risk,
        reports: mut<Reports>): boolean {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
        appendRow(this.obligations, new Boundary(node, origin, reason));
        return true;
    }

    exclude(this: mut<FailureChecks>, syntax: Syntax, headers: Headers, node: NodeId, action: Action): void {
        if (action.kind === "SourceCall" || action.kind === "ExternalCall" || effect(syntax, headers, action) !== null) this.excluded.append(node);
    }

    close(this: mut<FailureChecks>, syntax: Syntax, builder: BodyBuilder, headers: Headers, reports: mut<Reports>): boolean {
        if (this.count() === 0 || reports.hasErrors()) return true;
        const skipped = this.inactive(syntax.span(rowAt(this.obligations, 0).node), reports);
        return skipped !== null && new FailureGraph().solve(syntax, builder, headers, this.obligations, skipped, reports);
    }
}
