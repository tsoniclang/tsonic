import { ScalarFacts } from "../evaluate/constants.js";
import { NodeId, type DeclarationId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift } from "../model/operators.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { Wide } from "../platform/wide.js";
import { numeric, type Types } from "../types/formation.js";
import { signedInteger, widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./operations.js";

type Effect = DeclarationId | "Failure" | "Scalar" | null;

function effect(syntax: Syntax, action: Action): Effect {
    switch (action.kind) {
        case "Throw": return "Failure";
        case "Construct": return action.initializer?.declaration ?? null;
        case "OperatorCall":
        case "OperatorUpdate": return action.declaration;
        case "ResourceCall": return action.target.operation === "Lock" ? "Failure" : null;
        case "ExternalCall": return action.contract.failure() === "Never" ? null : "Failure";
        case "Await": return "Failure";
        case "SourceCall": return syntax.functionKind(syntax.definition(action.target.declaration.index())) === "Ordinary"
            ? action.target.declaration : null;
        case "MethodCall": return action.target.bound === null ? action.target.declaration : "Failure";
        case "IndexRead": case "IndexCopy": case "IndexPlace": return action.index === "Dynamic" ? "Failure" : null;
        case "ValueCall": return "Failure";
        case "Convert": return action.policy === "Checked" || action.target.rule === "TruncateOrFault" ? "Scalar" : null;
        case "Arithmetic":
        case "Compound":
            if (action.policy === "IEEE") return null;
            return action.policy === "Checked" || shift(action.operator)
                || action.operator === "Divide" || action.operator === "Remainder" ? "Scalar" : null;
        default: return null;
    }
}

function executable(builder: BodyBuilder, declaration: DeclarationId): NodeId {
    const body = builder.checkedBody(declaration);
    if (body === null) throw new Error("Missing selected callee");
    return body.body();
}

function provider(syntax: Syntax, builder: BodyBuilder, call: NodeId, reports: mut<Reports>): NodeId | "Failure" | null {
    let node = syntax.ungroup(syntax.child(call, 0));
    while (true) {
        if (!reports.admitWork("flow", 1, syntax.span(node))) return null;
        const action = builder.action(node);
        if (action?.kind === "ExternalValue") return "Failure";
        if (action?.kind === "FunctionValue") return syntax.functionKind(syntax.definition(action.declaration.index())) === "Ordinary"
            ? executable(builder, action.declaration) : null;
        if (action?.kind === "Closure") return syntax.arrowBody(node);
        if (action?.kind === "ExplicitMove" || action?.kind === "MoveClosure" || action?.kind === "ExplicitCopy") {
            node = syntax.ungroup(syntax.argument(node, 0));
            continue;
        }
        if ((action?.kind !== "LocalRead" && action?.kind !== "LocalCopy") || syntax.kind(action.local) !== "Const") return "Failure";
        const source = syntax.child(action.local, syntax.childCount(action.local) - 1);
        if (syntax.subtreeEnd(source) > node.index()) throw new Error("Unbound callable initializer");
        node = syntax.ungroup(source);
    }
}

class Summary {
    readonly body: NodeId;
    readonly callers = new List<Summary>();
    failing = false;

    constructor(body: NodeId) { this.body = body; }
}

class Boundary {
    readonly node: NodeId;
    readonly origin: Span;

    constructor(node: NodeId, origin: Span) {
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
    private positions = new PairIndex();
    private reached = new List<Summary>();
    private failures = new List<Summary>();
    private pending = new List<Pending>();
    private facts = new ScalarFacts("Body");

    private summary(this: mut<FailureGraph>, id: NodeId): mut<Summary> {
        const next = this.reached.count();
        const existing = this.positions.insert(id.index(), 0, next);
        if (existing === null) this.reached.append(new Summary(id));
        return this.reached.at(existing ?? next);
    }

    private fail(this: mut<FailureGraph>, summary: mut<Summary>): void {
        if (summary.failing) return;
        summary.failing = true;
        this.failures.append(summary);
    }

    private resolve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId,
        action: Action, reports: mut<Reports>): Summary | "Failure" | null {
        if (action.kind === "ValueCall") {
            const body = provider(syntax, builder, node, reports);
            return body === null || body === "Failure" ? body : this.summary(body);
        }
        const target = effect(syntax, action);
        if (target === null || target === "Failure") return target;
        if (target !== "Scalar") return this.summary(executable(builder, target));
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
                    const divisor = Wide.words(operand.bits.high, operand.bits.low).signed(widthOf(action.domain));
                    if (divisor.compare(Wide.of(1).negate()) !== 0) return null;
                }
            }
            if (action.kind === "Compound") return "Failure";
        }
        const result = this.facts.query(syntax, builder, types, node, reports, "Operand");
        return result === "Dynamic" || result === "Fault" ? "Failure" : null;
    }

    solve(this: mut<FailureGraph>, syntax: Syntax, builder: BodyBuilder, types: Types, obligations: List<Boundary>,
        excluded: List<NodeId>, reports: mut<Reports>): boolean {
        const first = syntax.span(obligations.at(0).node);
        if (!reports.admitWork("flow", excluded.count(), first)) return false;
        const skipped = new PairIndex();
        for (let index: uint32 = 0; index < excluded.count(); index += 1) skipped.insert(excluded.at(index).index(), 0, 0);
        for (let index: uint32 = 0; index < obligations.count(); index += 1) {
            const boundary = obligations.at(index);
            const action = builder.action(boundary.node);
            if (action === null) throw new Error("Missing selected boundary");
            const target = this.resolve(syntax, builder, types, boundary.node, action, reports);
            if (reports.stopped()) return false;
            if (target !== null) this.pending.append(new Pending(boundary, target === "Failure" ? null : target));
        }
        for (let index: uint32 = 0; index < this.reached.count(); index += 1) {
            const caller = this.reached.at(index);
            const block = caller.body;
            const end = syntax.subtreeEnd(block);
            if (!reports.admitWork("flow", end - block.index(), syntax.span(block))) return false;
            for (let position = block.index(); position < end; position += 1) {
                const node = new NodeId(position);
                const action = builder.action(node);
                if (action?.kind === "Try") {
                    if (syntax.catchBody(node) !== null) position = syntax.subtreeEnd(syntax.tryBody(node)) - 1;
                    const finalizer = syntax.finallyBody(node);
                    if (finalizer !== null && !action.finalizes) position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action?.kind === "Closure") {
                    position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action === null || skipped.lookup(position, 0) !== null) continue;
                const target = this.resolve(syntax, builder, types, node, action, reports);
                if (reports.stopped()) return false;
                if (target === "Failure") {
                    this.fail(caller);
                    break;
                }
                if (target !== null) target.callers.append(caller);
            }
        }
        for (let index: uint32 = 0; index < this.failures.count(); index += 1) {
            const summary = this.failures.at(index);
            const callers = summary.callers;
            if (!reports.admitWork("flow", callers.count(), syntax.span(summary.body))) return false;
            for (let slot: uint32 = 0; slot < callers.count(); slot += 1) this.fail(callers.at(slot));
        }
        for (let index: uint32 = 0; index < this.pending.count(); index += 1) {
            const item = this.pending.at(index);
            if (item.target !== null && !item.target.failing) continue;
            if (!reports.report(Finding.access("MOVE02", syntax.span(item.boundary.node), item.boundary.origin))) return false;
        }
        return true;
    }
}

export function failureEdge(syntax: Syntax, action: Action): boolean { return effect(syntax, action) !== null; }

export class FailureChecks {
    private excluded = new List<NodeId>();
    private obligations = new List<Boundary>();

    skips(): uint32 { return this.excluded.count(); }
    count(): uint32 { return this.obligations.count(); }

    rewind(this: mut<FailureChecks>, skipped: uint32, count: uint32): void {
        while (this.excluded.count() > skipped) this.excluded.pop();
        while (this.obligations.count() > count) this.obligations.pop();
    }

    observe(this: mut<FailureChecks>, syntax: Syntax, node: NodeId, action: Action,
        live: boolean, hole: Span | null, reports: mut<Reports>): boolean {
        if ((live && hole === null) || effect(syntax, action) === null) return true;
        if (!live) this.excluded.append(node);
        else if (hole !== null) {
            if (!reports.admitWork("flow", 1, syntax.span(node))) return false;
            this.obligations.append(new Boundary(node, hole));
        }
        return true;
    }

    close(syntax: Syntax, builder: BodyBuilder, types: Types, reports: mut<Reports>): boolean {
        if (this.count() === 0 || reports.hasErrors()) return true;
        return new FailureGraph().solve(syntax, builder, types, this.obligations, this.excluded, reports);
    }
}
