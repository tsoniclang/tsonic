import { CoreDeclaration } from "../../names/declarations/core.js";
import { type Condition, Residual } from "../../source/conditions.js";
import type { IdList } from "../../base/identity/list.js";
import { ungroup } from "../../names/modules/resolution.js";
import { issueEXTERNAL03, issueLINK10, issueUNSAFE01, issueUNSAFE02, issueUNSAFE03 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, libraryName, spelling } from "../../names/declarations/declaration.js";
import { parameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Family } from "../../names/declarations/symbol.js";
import { type borrow, Error, is, type ImplicitlyCopyable, move, type mut, type uint32 } from "../../platform/core.js";
import { appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import type { ExternalRules, ParameterRule } from "../../source/external.js";
import { AllowedText, AllowedTruth, type AllowedValue } from "../../source/facts.js";
import type { Span } from "../../source/span.js";
import { Arrow, Call, Construct, Index } from "../../syntax/nodes/expression.js";
import { Parameter } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { numeric } from "../../types/domains/domains.js";
import { isMinimum } from "../../types/builtins/faults.js";
import { SourceText } from "../../platform/text.js";
import { Calculation } from "../../types/domains/arithmetic.js";
import { numberIn } from "../../types/domains/numbers.js";
import type { Value } from "../rows/known.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import { Invocation } from "./calls.js";
import type { Context } from "../context/context.js";
import { fail } from "../branches/exits.js";
import type { DirectCall, ExpressionId, TypedExpression } from "../rows/expressions.js";
import { leftOut } from "../inference/overloads.js";
import type { Selected } from "../rows/targets.js";

// Unpack the direct body only. The caller checks the operation in its ordinary context.
export function written(bindings: Bindings, whole: Invocation): NodeId | null {
    const syntax = bindings.syntax();
    if (whole.supplied !== null || whole.count() !== 1) {
        return null;
    }
    const arrow = ungroup(syntax, whole.argument(bindings, 0));
    const data = syntax.production(arrow);
    if (!is<Arrow>(data) || data.parameters.count !== 0 || data.annotation !== null || data.suspension !== null) {
        return null;
    }
    return ungroup(syntax, data.body.of(arrow));
}

// The call that is acknowledged. It gives its result to the whole `unsafe(…)`, and there is no function.
export function acknowledged(context: Context, whole: Invocation, reports: mut<Reports>): Invocation | NodeId | null {
    const syntax = context.bindings.syntax();
    const site = syntax.span(whole.node);
    const call = written(context.bindings, whole);
    const data = call === null ? null : syntax.production(call);
    if (call !== null && is<Index>(data)) {
        return call;
    }
    if (call === null || !is<Call | Construct>(data)) {
        reports.report(Finding.plain(issueUNSAFE02, site, null));
        return null;
    }
    const inner = new Invocation(whole.node, call, data, whole.expected);
    if (is<Construct>(data)) {
        return inner;
    }
    const name = ungroup(syntax, data.callee.of(call));
    if (context.bindings.named(name)) {
        const value = context.bindings.requireValue(name, reports);
        if (value === null) {
            return null;
        }
        if (is<CoreDeclaration>(value)) {
            const primitive = value.primitive();
            if (primitive !== null && primitive.raw) {
                return inner;
            }
        }
        if (!is<Family>(value)) {
            reports.report(refused(syntax, call, site));
            return null;
        }
    }
    return inner;
}

// The acknowledgement must select a raw declaration directly.
export function refused(syntax: Syntax, call: NodeId, whole: Span): Finding {
    return Finding.plain(issueUNSAFE02, syntax.span(call), whole);
}

// Whether there is a condition now.
function appendCondition(words: mut<TextPieces>, after: boolean, name: string, condition: Condition): boolean {
    if (condition === null) {
        return after;
    }
    if (after) {
        appendText(words, "; ");
    }
    appendText(words, name);
    appendText(words, ": ");
    appendText(words, is<Residual>(condition) ? condition.text : "not the smallest number of its type");
    return true;
}

// What the author of the program has to make sure of, for the operation and then for its inputs.
function conditionsOf(syntax: Syntax, definition: NodeId, rules: ExternalRules): string {
    const list = parameters(syntax, definition);
    if (list === null) {
        throw new Error("Expected an external operation");
    }
    let words = createText();
    appendText(words, "This has to hold: ");
    const whole = rules.effects.condition;
    if (whole !== null) {
        appendText(words, whole);
    }
    let after = whole !== null;
    if (rules.receiver !== null) {
        after = appendCondition(words, after, "this", rules.receiver.condition);
    }
    for (let slot: uint32 = 0; slot < rules.parameterCount(); slot += 1) {
        const input = syntax.child(definition, list.first + slot);
        const data = syntax.production(input);
        if (!is<Parameter>(data)) {
            throw new Error("Expected an input");
        }
        after = appendCondition(words, after, spelling(syntax, data.name.of(input)), rules.parameter(slot).condition);
    }
    return finishText(words);
}

function unacknowledged(context: Context, declaration: DeclarationId, rules: ExternalRules, site: Span): Finding {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const reason = conditionsOf(syntax, bindings.definition(declaration), rules);
    return Finding.hinted(issueUNSAFE01, site, syntax.span(bindings.nameNode(declaration)), reason);
}

function bodyCondition(bindings: Bindings, declaration: DeclarationId, site: Span): Finding | null {
    const syntax = bindings.syntax();
    const condition = syntax.items.obligation(bindings.definition(declaration).position);
    if (condition === null) {
        return null;
    }
    let words = createText();
    appendText(words, "This has to hold: ");
    appendText(words, condition);
    return Finding.hinted(issueUNSAFE01, site, syntax.span(bindings.nameNode(declaration)), finishText(words));
}

// Why the name of a function cannot be a value: a function type has no place for a condition or a list of values.
export function refusedValue(context: Context, target: Selected, site: Span): Finding | null {
    const bindings: borrow<Bindings> = context.bindings;
    const missing = leftOut(bindings, target.declaration);
    if (missing !== null) {
        const omission = bindings.syntax().items.omission(missing);
        return Finding.unavailable(issueLINK10, site, omission.name, omission.reason);
    }
    const slot = target.header.external;
    if (slot === null) {
        return bodyCondition(bindings, target.declaration, site);
    }
    const rules = context.headers.rules(slot);
    const name = bindings.nameNode(target.declaration);
    const reason = rules.effects.unsupported;
    if (reason !== null) {
        const shown = libraryName(bindings.syntax(), bindings.definition(target.declaration), name);
        return Finding.unavailable(issueLINK10, site, shown, reason);
    }
    if (rules.unsafe) {
        return unacknowledged(context, target.declaration, rules, site);
    }
    return rules.limited() ? Finding.plain(issueEXTERNAL03, site, bindings.syntax().span(name)) : null;
}

// The same comparison decides a declared input and rules out an omitted overload.
export function allows(allowed: AllowedValue | null, value: Value): boolean {
    if (allowed === null || value === null) {
        return false;
    }
    if (is<AllowedText>(allowed)) {
        return is<string>(value) && value === allowed.text;
    }
    if (!is<Scalar>(value)) {
        return false;
    }
    if (is<AllowedTruth>(allowed)) {
        const truth = value.booleanValue();
        return truth !== null && truth === allowed.value;
    }
    const domain = numeric(value.kind);
    if (domain === null) {
        return false;
    }
    const bits = numberIn(new SourceText(allowed.value, 0), domain);
    let arithmetic = new Calculation();
    return bits !== null && arithmetic.equal(value.bits, bits, domain);
}

function listed(rows: TypedRows, rule: ParameterRule, id: ExpressionId): boolean {
    const value = rows.known.written(rows.expressions, id);
    for (let slot: uint32 = 0; slot < rule.valueCount(); slot += 1) {
        if (allows(rule.value(slot), value)) {
            return true;
        }
    }
    return false;
}

export class ExternalUse implements ImplicitlyCopyable {
    private readonly target: Selected;
    private readonly invocation: Invocation;

    constructor(target: Selected, invocation: Invocation) {
        this.target = target;
        this.invocation = invocation;
    }

    private values(context: Context, rows: TypedRows, inputs: IdList<TypedExpression>, reports: mut<Reports>): boolean {
        const slot = this.target.header.external;
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(this.target.declaration);
        const list = parameters(syntax, definition);
        if (slot === null || list === null) {
            throw new Error("Missing contract of an external operation");
        }
        const rules: borrow<ExternalRules> = context.headers.rules(slot);
        let valid = true;
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            const rule = rules.parameter(i);
            const value = rows.expressions.at(inputs.at(i));
            if (rule.limited() && !listed(rows, rule, inputs.at(i))) {
                const input = syntax.child(definition, list.first + i);
                reports.report(Finding.plain(issueEXTERNAL03, syntax.span(value.node), syntax.span(input)));
                valid = false;
            }
            if (!rule.excludesMinimum()) {
                continue;
            }
            const domain = numeric(context.headers.types().kind(value.type));
            const bits = rows.known.bits(rows.expressions, inputs.at(i));
            if (domain === null || bits === null || !isMinimum(domain, bits)) {
                continue;
            }
            const parameter = syntax.child(definition, list.first + i);
            reports.report(Finding.plain(issueUNSAFE03, syntax.span(value.node), syntax.span(parameter)));
            valid = false;
        }
        return valid;
    }

    // The condition of an operation is acknowledged exactly where it has one, and the known inputs keep to it.
    permitted(context: Context, rows: TypedRows, inputs: IdList<TypedExpression>, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const site = syntax.span(this.invocation.call);
        const unsafe = this.invocation.acknowledged();
        const slot = this.target.header.external;
        if (slot === null) {
            const finding = bodyCondition(context.bindings, this.target.declaration, site);
            if (finding === null && !unsafe) {
                return true;
            }
            if (finding !== null && unsafe) {
                return true;
            }
            if (finding !== null) {
                reports.report(move(finding));
            } else {
                reports.report(refused(syntax, this.invocation.call, syntax.span(this.invocation.node)));
            }
            return false;
        }
        const rules = context.headers.rules(slot);
        const node = context.bindings.nameNode(this.target.declaration);
        const reason = rules.effects.unsupported;
        if (reason !== null) {
            const name = libraryName(syntax, context.bindings.definition(this.target.declaration), node);
            reports.report(Finding.unavailable(issueLINK10, site, name, reason));
            return false;
        }
        const device = rules.effects.device;
        const role = device === null ? null : device.role;
        const barrier = role !== null && role === "barrier";
        if (rules.unsafe !== unsafe && !(unsafe && barrier)) {
            reports.report(
                unsafe
                    ? Finding.plain(issueUNSAFE02, site, syntax.span(node))
                    : unacknowledged(context, this.target.declaration, rules, site),
            );
            return false;
        }
        return !context.exits.active || this.values(context, rows, inputs, reports);
    }
}

// One column of the contract, for the inputs that the operation can change.
function change(
    context: mut<Context>,
    rows: mut<TypedRows>,
    call: DirectCall,
    failing: boolean,
    reports: mut<Reports>,
): void {
    const slot = call.target.header.external;
    if (slot === null) {
        throw new Error("Missing contract of an external operation");
    }
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const rules: borrow<ExternalRules> = context.headers.rules(slot);
    const receiver = call.target.header.receiver;
    const before: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < call.count; i += 1) {
        const access =
            receiver !== null && i === 0
                ? receiver
                : context.headers.types().parameterAccess(call.target.header.signature, i - before);
        if (!access.mutable()) {
            continue;
        }
        const id = rows.argument(call.first, i);
        const site = syntax.span(rows.expressions.at(id).node);
        const write = failing ? rules.input(i).failure : rules.input(i).normal;
        if (write.whole()) {
            context.flow.exclusive(context.headers.types(), rows, id, site, reports);
        } else if (write.changes()) {
            context.flow.contents(rows, id, site, reports);
        }
    }
}

// Both ends start from what holds after the inputs. True if the operation can fail here.
export function performed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    call: DirectCall,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const slot = call.target.header.external;
    if (slot === null) {
        return false;
    }
    const fails = context.headers.rules(slot).effects.mayFail && context.exits.active;
    if (fails) {
        const mark = context.flow.facts.mark();
        const removed = context.flow.written.count();
        change(context, rows, call, true, reports);
        fail(context, site, reports);
        context.flow.facts.undo(mark);
        context.flow.written.truncate(removed);
    }
    change(context, rows, call, false, reports);
    return fails;
}
