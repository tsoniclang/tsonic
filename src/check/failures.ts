import { NodeList } from "../model/id-lists.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { NodeId } from "../model/ids.js";
import type { Headers } from "../signatures/headers.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Span } from "../model/span.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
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

export class InvocationTarget implements ImplicitlyCopyable {
    readonly definition: NodeId | null;

    constructor(definition: NodeId | null) { this.definition = definition; }
}

export const opaqueTarget = new InvocationTarget(null);

export function invokedDefinition(syntax: Syntax, builder: BodyBuilder, call: NodeId, action: Action,
    reports: mut<Reports>): InvocationTarget | null {
    if (action.kind === "Construct") {
        return action.initializer === null ? null : new InvocationTarget(syntax.definition(action.initializer.declaration.index()));
    }
    if (action.kind === "OperatorCall" || action.kind === "OperatorUpdate") {
        return new InvocationTarget(syntax.definition(action.declaration.index()));
    }
    if (action.kind === "MethodCall") {
        const target = syntax.definition(action.target.declaration.index());
        return syntax.kind(target) === "Requirement" ? opaqueTarget : new InvocationTarget(target);
    }
    if (action.kind === "ExternalCall" || action.kind === "SourceCall") {
        return new InvocationTarget(syntax.definition(action.target.declaration.index()));
    }
    if (action.kind === "ValueCall") return callableSource(syntax, builder, syntax.child(call, 0), reports);
    return null;
}

export function callableSource(syntax: Syntax, builder: BodyBuilder, expression: NodeId,
    reports: mut<Reports>): InvocationTarget | null {
    let node = syntax.ungroup(expression);
    while (true) {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return null;
        const action = builder.action(node);
        if (action !== null && (action.kind === "ExternalValue" || action.kind === "FunctionValue")) {
            return new InvocationTarget(syntax.definition(action.declaration.index()));
        }
        if (action !== null && action.kind === "Closure") return new InvocationTarget(node);
        if (action !== null && (action.kind === "ExplicitMove" || action.kind === "MoveClosure" || action.kind === "ExplicitCopy")) {
            node = syntax.ungroup(syntax.argument(node, 0));
            continue;
        }
        if ((action === null || (action.kind !== "LocalRead" && action.kind !== "LocalCopy")) || syntax.kind(action.local) !== "Const") return opaqueTarget;
        const source = syntax.child(action.local, syntax.childCount(action.local) - 1);
        if (syntax.subtreeEnd(source) > node.index()) throw new Error("Unbound callable initializer");
        node = syntax.ungroup(source);
    }
}

class FailureTarget implements ImplicitlyCopyable {
    readonly position: uint32 | null;

    constructor(position: uint32 | null) { this.position = position; }
}

const directFailure = new FailureTarget(null);

class Summary {
    readonly body: NodeId;
    readonly target: FailureTarget;
    private callers: Uint32Vector | null;
    failing: boolean;

    constructor(body: NodeId, position: uint32) {
        this.body = body;
        this.target = new FailureTarget(position);
        this.callers = null;
        this.failing = false;
    }

    link(this: mut<Summary>, caller: uint32): void {
        if (this.callers === null) this.callers = new Uint32Vector(0xffff_ffff);
        this.callers.append(caller);
    }

    count(): uint32 { return this.callers === null ? 0 : this.callers.count(); }

    caller(index: uint32): uint32 {
        if (this.callers === null) throw new Error("Missing failure dependency");
        return this.callers.at(index);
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

class Pending implements ImplicitlyCopyable {
    readonly boundary: uint32;
    readonly target: FailureTarget;

    constructor(boundary: uint32, target: FailureTarget) {
        this.boundary = boundary;
        this.target = target;
    }
}

class FailureGraph {
    private positions: PairIndex;
    private reached: List<Summary>;
    private failures: Uint32Vector;
    private pending: List<Pending>;
    private facts: ScalarFacts;

    constructor(nodes: uint32) {
        this.positions = new PairIndex();
        this.reached = createList<Summary>();
        this.failures = new Uint32Vector(nodes);
        this.pending = createList<Pending>();
        this.facts = new ScalarFacts("Body", null);
    }

    private summary(this: mut<FailureGraph>, id: NodeId): FailureTarget {
        const next = rowCount(this.reached);
        const existing = this.positions.insert(id.index(), 0, next);
        if (existing === null) appendRow(this.reached, new Summary(id, next));
        return rowAt(this.reached, existing ?? next).target;
    }

    private fail(this: mut<FailureGraph>, position: uint32): void {
        let summary = editRow(this.reached, position);
        if (summary.failing) return;
        summary.failing = true;
        this.failures.append(position);
    }

    private resolve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, headers: Headers, node: NodeId,
        action: Action, reports: mut<Reports>): FailureTarget | null {
        const target = effect(syntax, headers, action);
        if (target === null) return null;
        if (target === "Failure") return directFailure;
        if (target === "Invocation") {
            const selected = invokedDefinition(syntax, builder, node, action, reports);
            if (selected === null) return null;
            const source = selected.definition;
            if (source === null) return directFailure;
            const kind = syntax.kind(source);
            if (kind === "ExternalFunction") {
                const position = headers.external.position(source);
                return position !== null && headers.external.at(syntax, source, position).failure() === "Never" ? null : directFailure;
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
                if (operand === "Dynamic" || operand === "Fault") return directFailure;
                if (operand === true || operand === false || operand === "Absence" || operand.kind !== "Number") {
                    throw new Error("Expected integer operand");
                }
                const zero = operand.bits.low === 0 && operand.bits.high === 0;
                if (shift(action.operator)) {
                    if (action.operator === "ShiftRight" || action.policy !== "Checked" || zero) return null;
                } else {
                    if (zero) return directFailure;
                    if (action.operator === "Remainder" || action.policy !== "Checked" || !signedInteger(action.domain)) return null;
                    const divisor = signedWide(wideInteger(operand.bits), widthOf(action.domain));
                    if (compareWide(divisor, negateWide(wideWord(1))) !== 0) return null;
                }
            }
            if (action.kind === "Compound") return directFailure;
        }
        const result = this.facts.query(syntax, builder, types, node, reports, "Operand");
        return result === "Dynamic" || result === "Fault" ? directFailure : null;
    }

    solve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, headers: Headers, obligations: List<Boundary>,
        skipped: PairIndex, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < rowCount(obligations); index += 1) {
            const boundary = rowAt(obligations, index);
            if (boundary.reason === "Drop") {
                const target = this.summary(boundary.node);
                appendRow(this.pending, new Pending(index, target));
                continue;
            }
            const action = builder.action(boundary.node);
            if (action === null) throw new Error("Missing selected boundary");
            const target = this.resolve(syntax, builder, headers, boundary.node, action, reports);
            if (reports.stopped()) return false;
            if (target !== null) appendRow(this.pending, new Pending(index, target));
        }
        for (let index: uint32 = 0; index < rowCount(this.reached); index += 1) {
            const block = rowAt(this.reached, index).body;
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
                if (target === null) continue;
                if (target.position === null) {
                    this.fail(index);
                    break;
                }
                editRow(this.reached, target.position).link(index);
            }
        }
        for (let index: uint32 = 0; index < this.failures.count(); index += 1) {
            const failed = this.failures.at(index);
            const summary = rowAt(this.reached, failed);
            const count = summary.count();
            if (!reports.admitWork("flow", count, syntax.span(summary.body))) return false;
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const caller = rowAt(this.reached, failed).caller(slot);
                this.fail(caller);
            }
        }
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const item = rowAt(this.pending, index);
            const target = item.target.position;
            if (target !== null && !rowAt(this.reached, target).failing) continue;
            const boundary = rowAt(obligations, item.boundary);
            const site = syntax.span(boundary.node);
            const issue = boundary.reason === "Hole" ? Finding.access("MOVE02", site, boundary.origin)
                : boundary.reason === "Capture" ? Finding.access("ARROW02", site, boundary.origin)
                : boundary.reason === "Loan" ? Finding.access("LOAN02", site, boundary.origin)
                : Finding.release(boundary.reason === "Drop" ? "DROP03" : "FINISH02", site, boundary.origin);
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
        if (skipped === null) return false;
        let graph = new FailureGraph(syntax.count());
        return graph.solve(syntax, builder, headers, this.obligations, skipped, reports);
    }
}
