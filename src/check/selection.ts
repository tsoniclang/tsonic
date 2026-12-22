import { legacyArgument, legacyArgumentCount, legacyDefinitionName, legacyFirstArgument, legacyParameter,
    legacyParameterCount, legacyTypeArguments, legacyTypeParameterCount } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { issueACCESS02, issueCALL02, issueCALL03, issueCALL04 } from "../diagnostics/codes.js";
import { kindCallable, type Kind } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { isLeft, takeLeft, takeRight } from "../platform/choice.js";
import type { LocalFlow } from "./locals.js";
import { Candidate, infer } from "./inference.js";
import { appendRow, createList, popRow, rowAt, rowCount, swapRows, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { PairIndex } from "../base/pair-index.js";
import type { MethodSelection } from "./call-actions.js";
import type { Bindings } from "../binding/scopes.js";
import type { Family } from "../binding/links.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId, type TypeDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, invalidRange, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type TypeList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import { ChoiceArms, type PendingOperands } from "./literals.js";

export class ViableCandidates {
    private positions: Uint32Vector;
    private signatures: TypeList;

    constructor(count: uint32) {
        this.positions = new Uint32Vector(count);
        this.signatures = new IdList<TypeDomain>();
    }

    append(this: mut<ViableCandidates>, candidate: Candidate): void {
        this.positions.append(candidate.position);
        this.signatures.append(candidate.signature);
    }

    count(): uint32 { return this.positions.count(); }
    position(index: uint32): uint32 { return this.positions.at(index); }
    signature(index: uint32): TypeId { return this.signatures.at(index); }
}

export class Alternatives {
    viable: ViableCandidates | null;
    selected: Candidate | null;

    constructor() {
        this.viable = null;
        this.selected = null;
    }
}

export class Candidates {
    private readonly first: Family | null;
    private readonly second: Family | null;
    private readonly initial: MethodSelection | null;
    private rest: List<MethodSelection> | null;

    private constructor(first: Family | null, second: Family | null, initial: MethodSelection | null) {
        this.first = first;
        this.second = second;
        this.initial = initial;
        this.rest = null;
    }

    static declarations(first: Family, second: Family | null): Candidates {
        return new Candidates(first, second, null);
    }

    static methods(first: MethodSelection): Candidates {
        return new Candidates(null, null, first);
    }

    append(this: mut<Candidates>, selection: MethodSelection): void {
        if (this.initial === null) throw new Error("Expected method group");
        if (this.rest === null) this.rest = createList<MethodSelection>();
        appendRow(this.rest, selection);
    }

    count(): uint32 {
        if (this.first === null) return this.rest === null ? 1 : rowCount(this.rest) + 1;
        return this.second === null ? this.first.count() : this.first.count() + this.second.count();
    }

    hasMethods(): boolean { return this.initial !== null; }

    method(slot: uint32): MethodSelection {
        if (this.initial === null) throw new Error("Expected method group");
        if (slot === 0) return this.initial;
        if (this.rest === null) invalidRange("Invalid method");
        return rowAt(this.rest, slot - 1);
    }

    at(bindings: Bindings, slot: uint32): DeclarationId {
        if (this.first === null) return this.method(slot).declaration;
        const offset = this.first.count();
        if (slot < offset) return bindings.overload(this.first, slot);
        if (this.second === null) invalidRange("Invalid overload");
        return bindings.overload(this.second, slot - offset);
    }

    signature(syntax: Syntax, headers: Headers, slot: uint32, declaration: DeclarationId): TypeId {
        return this.initial === null ? headers.callableType(syntax, declaration) : this.method(slot).type;
    }
}

export function argumentType(builder: BodyBuilder, node: NodeId): TypeId {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing checked argument");
    return action.type;
}

function rank(syntax: Syntax, call: NodeId, builder: BodyBuilder, headers: mut<Headers>, literals: PendingOperands | null,
    signature: TypeId, slot: uint32, reports: mut<Reports>): uint32 | null {
    const node = legacyArgument(syntax, call, slot);
    const formal = headers.types().parameterType(signature, slot);
    const position = legacyFirstArgument(syntax, call) + slot;
    const arrow = literals === null ? null : literals.arrow(position);
    if (arrow !== null) {
        const context = arrow.context(syntax, builder.bindings, headers, formal, reports);
        return context === null ? null : context.position === formal.position ? 0 : 1;
    }
    // Applicability has already checked both arms against this candidate.
    if (literals !== null && literals.choice(position) !== null) return 1;
    if (literals !== null && literals.hasLiteral(position)) {
        return literals.literal(position).rank(headers.types(), formal, reports, syntax.span(node));
    }
    return formal.position === argumentType(builder, node).position ? 0 : 1;
}

class ArgumentMismatch implements ImplicitlyCopyable {
    private readonly site: NodeId;
    private readonly parameter: NodeId | null;
    private readonly expected: Kind;
    private readonly actual: Kind | null;
    private readonly floatingLiteral: boolean;

    constructor(site: NodeId, parameter: NodeId | null, expected: Kind, actual: Kind | null, floatingLiteral: boolean) {
        this.site = site;
        this.parameter = parameter;
        this.expected = expected;
        this.actual = actual;
        this.floatingLiteral = floatingLiteral;
    }

    finding(syntax: Syntax): Finding {
        const related = this.parameter === null ? null : syntax.span(this.parameter);
        return Finding.difference(issueCALL03, syntax.span(this.site),
            related, typeName(this.expected), this.actual === null ? this.floatingLiteral ? "Float" : "Integer" : typeName(this.actual));
    }
}

export function mismatch(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, signature: TypeId,
    definition: NodeId | null, literals: PendingOperands | null, reports: mut<Reports>, prior: ArgumentMismatch | null): ArgumentMismatch | null {
    const count = headers.types().parameterCount(signature);
    if (!reports.admitWork(chargeCandidate, count, syntax.span(call))) return null;
    const first = legacyFirstArgument(syntax, call);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const formal = headers.types().parameterType(signature, slot);
        const node = legacyArgument(syntax, call, slot);
        const pending = literals === null ? null : literals.choice(first + slot);
        let choice = pending === null ? null : pending.arms(builder);
        if (literals === null || !literals.has(first + slot)) {
            const actual = argumentType(builder, node);
            if (builder.fit(syntax, headers, node, formal, actual, null, reports)) continue;
            if (reports.stopped() || builder.preparation.pending()) return null;
            choice = ChoiceArms.joined(syntax, builder, headers.types(), node, actual, formal);
            if (choice === null) return prior ?? wrongArgument(syntax, call, builder, headers.types(), signature, slot, definition, literals);
        }
        if (choice !== null) {
            const failed = choice.mismatch(syntax, builder, headers, formal, syntax.span(node), reports);
            if (reports.stopped() || builder.preparation.pending()) return null;
            if (failed === null) continue;
            if (prior !== null) return prior;
            const parameter = definition === null ? null : legacyParameter(syntax, definition, slot);
            return new ArgumentMismatch(failed.site, parameter, headers.types().kind(formal), headers.types().kind(failed.type()), false);
        }
        if (rank(syntax, call, builder, headers, literals, signature, slot, reports) === null) {
            if (reports.stopped() || builder.preparation.pending()) return null;
            return prior ?? wrongArgument(syntax, call, builder, headers.types(), signature, slot, definition, literals);
        }
    }
    return null;
}

function wrongArgument(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    slot: uint32, definition: NodeId | null, literals: PendingOperands | null): ArgumentMismatch {
    const node = legacyArgument(syntax, call, slot);
    const parameter = definition === null ? null : legacyParameter(syntax, definition, slot);
    const position = legacyFirstArgument(syntax, call) + slot;
    const expected = types.kind(types.parameterType(signature, slot));
    if (literals !== null && literals.arrow(position) !== null) return new ArgumentMismatch(node, parameter, expected, kindCallable, false);
    if (literals !== null && literals.hasLiteral(position)) {
        return new ArgumentMismatch(node, parameter, expected, null, literals.literal(position).floating());
    }
    return new ArgumentMismatch(node, parameter, expected, types.kind(argumentType(builder, node)), false);
}

function dominates(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, left: TypeId, right: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const types = headers.types();
    const count = types.parameterCount(left);
    if (!reports.admitWork(chargeCandidate, count, syntax.span(call))) return false;
    let strict = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const first = rank(syntax, call, builder, headers, literals, left, slot, reports);
        if (reports.stopped()) return false;
        const second = rank(syntax, call, builder, headers, literals, right, slot, reports);
        if (reports.stopped()) return false;
        if (first === null || second === null) throw new Error("Inapplicable candidate in ranking");
        if (first > second) return false;
        if (first < second) strict = true;
    }
    return strict;
}

function checkContexts(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, operands: PendingOperands,
    candidates: mut<List<Candidate>>, family: Candidates, reports: mut<Reports>): boolean {
    const count = legacyArgumentCount(syntax, call);
    if (!reports.admitWork(chargeCandidate, count, syntax.span(call))) return false;
    for (let slot: uint32 = 0; slot < count && rowCount(candidates) > 1; slot += 1) {
        const arrow = operands.arrow(legacyFirstArgument(syntax, call) + slot);
        if (arrow === null) continue;
        const site = syntax.span(arrow.site);
        if (!reports.admitWork(chargeCandidate, rowCount(candidates), site)) return false;
        const firstPosition = rowAt(candidates, 0).position;
        const firstSignature = rowAt(candidates, 0).signature;
        let expectations = new IdList<TypeDomain>();
        let same = true;
        for (let index: uint32 = 0; index < rowCount(candidates); index += 1) {
            const formal = headers.types().parameterType(rowAt(candidates, index).signature, slot);
            const context = arrow.selected(syntax, builder.bindings, headers, formal, reports);
            if (context === null) return false;
            if (index !== 0 && context.position !== expectations.at(0).position) same = false;
            expectations.append(context);
        }
        if (same) continue;
        if (!reports.admitWork(chargeCandidate, rowCount(candidates), site)) return false;
        let retained: uint32 = 0;
        for (let index: uint32 = 0; index < rowCount(candidates); index += 1) {
            const matches = builder.preparation.checkArrow(arrow.site, expectations.at(index), arrow.movement !== null);
            if (matches === null) return false;
            if (!matches) continue;
            if (retained !== index) swapRows(candidates, retained, index);
            retained += 1;
        }
        if (retained === 0) {
            const definition = syntax.definition(family.at(builder.bindings, firstPosition).position);
            reports.report(wrongArgument(syntax, call, builder, headers.types(), firstSignature, slot, definition, operands).finding(syntax));
            return false;
        }
        while (rowCount(candidates) > retained) popRow(candidates);
    }
    return true;
}

export function commitSelection(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, family: Candidates,
    literals: PendingOperands | null, winner: Candidate, previewed: boolean, reports: mut<Reports>): boolean {
    const owner = family.at(builder.bindings, winner.position);
    if (previewed) {
        const wrong = mismatch(syntax, call, builder, headers, winner.signature, syntax.definition(owner.position), literals, reports,
            null);
        if (reports.stopped() || builder.preparation.pending()) return false;
        if (wrong !== null) {
            reports.report(wrong.finding(syntax));
            return false;
        }
    }
    if (winner.threadUses !== null) {
        const count = rowCount(winner.threadUses);
        if (!reports.admitWork(chargeCandidate, count, syntax.span(call))) return false;
        for (let index: uint32 = 0; index < count; index += 1) appendRow(headers.threadUses, rowAt(winner.threadUses, index));
    }
    if (winner.actuals !== null) {
        const supplied = legacyTypeArguments(syntax, call);
        for (let slot: uint32 = 0; slot < winner.actuals.count; slot += 1) {
            const where = supplied !== null && slot < syntax.childCount(supplied) ? syntax.span(syntax.child(supplied, slot)) : syntax.span(call);
            const actual = headers.types().substitutionArgument(winner.actuals, slot);
            headers.forwardRequirement(owner, slot, actual, where);
        }
    }
    return commitArguments(syntax, call, builder, headers, winner.signature, literals, reports);
}

export function rankCandidates(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, family: Candidates,
    literals: PendingOperands | null, alternatives: mut<Alternatives | null>, locals: mut<LocalFlow>, reports: mut<Reports>): Candidate | null {
    const count = legacyArgumentCount(syntax, call);
    const site = syntax.span(call);
    let single: Candidate | null = null;
    let applicable: List<Candidate> | null = null;
    let rejected: ArgumentMismatch | null = null;
    let inference: Finding | null = null;
    let fulfilled: PairIndex | null = null;
    for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
        const declaration = family.at(builder.bindings, slot);
        const definition = syntax.definition(declaration.position);
        if (legacyParameterCount(syntax, definition) !== count) continue;
        if (!builder.preparation.requireHeader(syntax, headers.inputs, declaration, call, reports)) return null;
        if (!headers.resolved(syntax, declaration)) return null;
        const template = family.signature(syntax, headers, slot, declaration);
        let candidate: Candidate;
        if (legacyTypeParameterCount(syntax, definition) === 0 && legacyTypeArguments(syntax, call) === null) {
            candidate = new Candidate(slot, template, null, null);
        } else {
            const method = family.hasMethods() ? family.method(slot) : null;
            const trial = infer(syntax, headers, builder, call, slot, declaration, template, method, literals, locals, reports);
            if (trial === null) return null;
            if (!isLeft(trial)) {
                if (inference === null) inference = takeRight(move(trial));
                continue;
            }
            candidate = takeLeft(move(trial));
        }
        const signature = candidate.signature;
        const wrong = mismatch(syntax, call, builder, headers, signature, definition, literals, reports, rejected);
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (wrong !== null) {
            rejected = wrong;
            continue;
        }
        if (family.hasMethods() && family.count() > 1 && candidate.actuals !== null) {
            if (fulfilled === null) fulfilled = new PairIndex();
            if (fulfilled.insert(declaration.position, template.position, 0) !== null) continue;
        }
        if (applicable === null) {
            if (single === null) {
                single = move(candidate);
                continue;
            }
            applicable = createList<Candidate>();
            appendRow(applicable, move(single));
            single = null;
        }
        appendRow(applicable, move(candidate));
    }
    if (applicable === null) {
        if (single !== null) return move(single);
        if (rejected !== null) reports.report(rejected.finding(syntax));
        else if (inference !== null) reports.report(move(inference));
        else {
            const first = syntax.definition(family.at(builder.bindings, 0).position);
            reports.report(Finding.difference(issueCALL02, site,
                syntax.span(legacyDefinitionName(syntax, first)), legacyParameterCount(syntax, first), count));
        }
        return null;
    }
    if (literals !== null && literals.hasArrows()
        && !checkContexts(syntax, call, builder, headers, literals, applicable, family, reports)) return null;
    const width = rowCount(applicable);
    if (width === 1) return popRow(applicable);
    let best: uint32 = 0;
    for (let index: uint32 = 1; index < width; index += 1) {
        const other = rowAt(applicable, index).signature;
        const current = rowAt(applicable, best).signature;
        if (dominates(syntax, call, builder, headers, other, current, literals, reports)) best = index;
        if (reports.stopped()) return null;
    }
    const signature = rowAt(applicable, best).signature;
    let viable = alternatives === null ? null : new ViableCandidates(width);
    for (let index: uint32 = 0; index < width; index += 1) {
        const other = rowAt(applicable, index);
        if (viable !== null) viable.append(other);
        if (index === best) continue;
        if (dominates(syntax, call, builder, headers, signature, other.signature, literals, reports)) continue;
        if (!reports.stopped()) {
            const name = legacyDefinitionName(syntax, syntax.definition(family.at(builder.bindings, other.position).position));
            reports.report(Finding.plain(issueCALL04, site, syntax.span(name)));
        }
        return null;
    }
    if (alternatives !== null) alternatives.viable = move(viable);
    if (best !== width - 1) swapRows(applicable, best, width - 1);
    return popRow(applicable);
}

export function commitArguments(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>, signature: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const first = legacyFirstArgument(syntax, call);
    for (let slot = first; slot < syntax.childCount(call); slot += 1) {
        const arrow = literals === null ? null : literals.arrow(slot);
        if (arrow !== null) {
            const formal = headers.types().parameterType(signature, slot - first);
            const context = arrow.selected(syntax, builder.bindings, headers, formal, reports);
            if (context === null) return false;
            arrow.commit(syntax, builder, headers.types(), syntax.child(call, slot), context);
            continue;
        }
        const destination = headers.types().parameterType(signature, slot - first);
        const argument = syntax.child(call, slot);
        if (literals !== null && literals.hasLiteral(slot)) {
            if (!literals.literal(slot).commit(syntax, builder, headers.editTypes(), argument, destination, reports)) return false;
            continue;
        }
        const actual = argumentType(builder, argument);
        const access = headers.types().parameterAccess(signature, slot - first);
        if (!builder.fit(syntax, headers, argument, destination, actual,
            access.local(), reports)) {
            if (!reports.stopped() && !builder.preparation.pending()) {
                reports.report(access.mutable() ? Finding.plain(issueACCESS02, syntax.span(argument), syntax.span(call))
                    : Finding.difference(issueCALL03, syntax.span(argument),
                        null, typeName(headers.types().kind(destination)), typeName(headers.types().kind(actual))));
            }
            return false;
        }
    }
    return true;
}

export function argumentsReady(syntax: Syntax, call: NodeId, builder: BodyBuilder, literals: PendingOperands | null): boolean {
    for (let index = legacyFirstArgument(syntax, call); index < syntax.childCount(call); index += 1) {
        if ((literals === null || !literals.has(index)) && builder.action(syntax.child(call, index)) === null) return false;
    }
    return true;
}
