import type { Family } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import { conversionRule, type CopyOperation, type OverflowScope, type PatternOperation, type Scalar } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric, ParameterList, TypeList, type Types } from "../types/formation.js";
import { accepts, supportsCopy } from "../types/relations.js";
import type { PendingOperands } from "./literals.js";
import type { BodyBuilder } from "./contexts.js";
import { Construction, CopyTarget, ExplicitCopy, Conversion, ConversionTarget, EvaluationAction, Initializer, MethodCall, NamedFunction, OverflowAction, PatternTarget, TypeTest, SourceCall, ValueCall } from "./operations.js";

export type NamedCallee = PatternOperation | Family | CopyOperation | Scalar | OverflowScope;

export function constructionTarget(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, headers: Headers,
    builder: mut<BodyBuilder>, reports: mut<Reports>): Construction | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const scope = bindings.blockScope(owner);
    const value = bindings.value(syntax, scope, name);
    if (value === null) return bindings.missingValue(name, reports);
    if (value === "Absence" || value.kind !== "Constructor") {
        const original = value === "Absence" ? null : value.kind === "Family" ? bindings.nameNode(value.at(0))
            : value.kind === "Local" ? syntax.child(value.declaration, 0)
            : value.kind === "Parameter" ? syntax.child(syntax.parameter(bindings.definition(owner), value.slot), 0) : null;
        reports.report(Finding.notConstructible(syntax.span(name), original === null ? null : syntax.span(original),
            syntax.spelling(name)));
        return null;
    }
    const declaration = bindings.definition(value.owner);
    const origin = syntax.span(bindings.nameNode(value.owner));
    const required = syntax.typeParameterCount(declaration);
    const supplied = syntax.childCount(target) - 1;
    if (required !== supplied) {
        reports.report(Finding.arity(syntax.span(target), origin, required, supplied));
        return null;
    }
    const initializer = bindings.initializer(value.owner);
    if (initializer !== null && syntax.restricted(bindings.definition(initializer))
        && bindings.parent(owner)?.index() !== value.owner.index()) {
        reports.report(Finding.member("FIELD02", syntax.span(name), syntax.span(bindings.nameNode(initializer))));
        return null;
    }
    const count = syntax.childCount(node) - 1;
    const arity = initializer === null ? 0 : syntax.parameterCount(bindings.definition(initializer));
    if (count !== arity) {
        const declared = initializer === null ? origin : syntax.span(bindings.nameNode(initializer));
        reports.report(Finding.callArity(syntax.span(node), declared, arity, count));
        return null;
    }
    let type = headers.declaredType(value.owner);
    if (supplied !== 0) {
        if (!reports.admitWork("substitution", supplied, syntax.span(target))) return null;
        const argumentsList = new TypeList();
        for (let index: uint32 = 0; index < supplied; index += 1) {
            const argument = headers.typeAt(syntax.child(target, index + 1));
            if (argument === null) return null;
            if (headers.types().constructorArity(argument) !== headers.types().binderArity(value.owner, index)) return null;
            const reason = headers.requirements.get(value.owner, index);
            if (reason !== null && headers.types().kind(argument) === "Void") {
                reports.report(Finding.simple(reason, syntax.span(syntax.child(target, index + 1))));
                return null;
            }
            argumentsList.append(argument);
        }
        type = headers.types().nominal(value.owner, argumentsList);
    }
    builder.decide(name, new EvaluationAction("ConstructorName", type));
    builder.decide(target, new EvaluationAction("ConstructorTarget", type));
    if (initializer === null) return new Construction(type, null);
    if (!headers.resolved(initializer)) return null;
    const signature = builder.substitutions.member(headers.types(), type, headers.callableType(initializer),
        reports, syntax.span(target));
    return signature === null ? null : new Construction(type, new Initializer(initializer, signature));
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, types: mut<Types>, node: NodeId, builder: mut<BodyBuilder>,
    target: Construction | null, literals: PendingOperands | null, reports: mut<Reports>): Construction | null {
    if (target === null || target.initializer === null) return target;
    if (!argumentsReady(syntax, node, builder, literals)) return null;
    const signature = target.initializer.signature;
    const wrong = mismatch(syntax, node, builder, types, signature, literals, reports);
    if (reports.stopped()) return null;
    if (wrong !== null) {
        const definition = bindings.definition(target.initializer.declaration);
        reports.report(wrongArgument(syntax, node, builder, types, signature, wrong, definition, literals));
        return null;
    }
    return commitArguments(syntax, node, builder, types, signature, literals, reports) ? target : null;
}

export function namedCallee(syntax: Syntax, bindings: Bindings, owner: DeclarationId, call: NodeId,
    reports: mut<Reports>): NamedCallee | null {
    const node = syntax.ungroup(syntax.child(call, 0));
    if (syntax.kind(node) !== "ValueName") return null;
    const binding = bindings.value(syntax, bindings.blockScope(owner), node);
    if (binding === null || binding === "Absence" || binding.kind === "Parameter" || binding.kind === "Local"
        || binding.kind === "Constructor" || binding.kind === "ReferenceDecorator") return null;
    if (binding.kind === "Family" && !reports.admitWork("candidate", binding.count(), syntax.span(call))) return null;
    return binding;
}

export function fixedInput(syntax: Syntax, headers: Headers, builder: BodyBuilder, call: NodeId, callee: NamedCallee | null,
    child: uint32): TypeId | null {
    if (child === 0) return null;
    const types = headers.types();
    let signature: TypeId;
    if (callee === null) {
        const value = builder.action(syntax.child(call, 0));
        if (value === null || types.kind(value.type) !== "Callable") return null;
        signature = value.type;
    } else {
        if (callee.kind !== "Family" || callee.count() !== 1) return null;
        const only = callee.at(0);
        if (!headers.resolved(only) || syntax.typeParameterCount(syntax.definition(only.index())) !== 0) return null;
        signature = headers.callableType(only);
    }
    if (types.parameterCount(signature) !== syntax.argumentCount(call)) return null;
    return types.parameterType(signature, child - syntax.firstArgument(call));
}

function argumentType(builder: BodyBuilder, node: NodeId): TypeId {
    const action = builder.action(node);
    if (action === null) throw new Error("Missing checked argument");
    return action.type;
}

function rank(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, literals: PendingOperands | null,
    signature: TypeId, slot: uint32, reports: mut<Reports>): uint32 | null {
    const node = syntax.argument(call, slot);
    const formal = types.parameterType(signature, slot);
    const literal = literals?.at(syntax.firstArgument(call) + slot) ?? null;
    if (literal !== null) return literal.rank(types, formal, reports, syntax.span(node));
    const type = argumentType(builder, node);
    if (formal.index() === type.index()) return 0;
    return accepts(types, formal, type, reports, syntax.span(node)) ? 1 : null;
}

function mismatch(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): uint32 | null {
    const count = types.parameterCount(signature);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (rank(syntax, call, builder, types, literals, signature, slot, reports) === null) return slot;
    }
    return null;
}

function wrongArgument(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, signature: TypeId,
    slot: uint32, definition: NodeId | null, literals: PendingOperands | null): Finding {
    const node = syntax.argument(call, slot);
    const related = definition === null ? null : syntax.span(syntax.parameter(definition, slot));
    return Finding.mismatch("CALL03", syntax.span(node), related, types.kind(types.parameterType(signature, slot)),
        literals?.at(syntax.firstArgument(call) + slot)?.value.form ?? types.kind(argumentType(builder, node)));
}

function checkValue(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types,
    literals: PendingOperands | null, reports: mut<Reports>): ValueCall | MethodCall | null {
    const callee = syntax.child(call, 0);
    const value = builder.action(callee);
    if (value === null) return null;
    const kind = types.kind(value.type);
    if (kind !== "Callable") {
        reports.report(Finding.mismatch("CALL01", syntax.span(callee), null, "Callable", kind));
        return null;
    }
    const action = builder.action(syntax.ungroup(callee));
    const method = action?.kind === "MethodTarget" ? action : null;
    const definition = method === null ? null : syntax.definition(method.declaration.index());
    const count = types.parameterCount(value.type);
    const supplied = syntax.argumentCount(call);
    if (count !== supplied) {
        reports.report(Finding.callArity(syntax.span(call), definition === null ? syntax.span(callee) : syntax.span(syntax.definitionName(definition)), count, supplied));
        return null;
    }
    const wrong = mismatch(syntax, call, builder, types, value.type, literals, reports);
    if (reports.stopped()) return null;
    if (wrong !== null) {
        reports.report(wrongArgument(syntax, call, builder, types, value.type, wrong, definition, literals));
        return null;
    }
    const result = types.resultType(value.type);
    return method === null ? new ValueCall(result, value.type) : new MethodCall(result, method);
}

function dominates(syntax: Syntax, call: NodeId, builder: BodyBuilder, types: Types, left: TypeId, right: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    const count = types.parameterCount(left);
    if (!reports.admitWork("candidate", count, syntax.span(call))) return false;
    let strict = false;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const first = rank(syntax, call, builder, types, literals, left, slot, reports);
        if (reports.stopped()) return false;
        const second = rank(syntax, call, builder, types, literals, right, slot, reports);
        if (reports.stopped()) return false;
        if (first === null || second === null) throw new Error("Inapplicable candidate in ranking");
        if (first > second) return false;
        if (first < second) strict = true;
    }
    return strict;
}

function select(syntax: Syntax, call: NodeId, builder: BodyBuilder, headers: Headers, family: Family,
    literals: PendingOperands | null, reports: mut<Reports>): NamedFunction | null {
    const types = headers.types();
    const count = syntax.argumentCount(call);
    const site = syntax.span(call);
    let winner: uint32 | null = null;
    let applicable: Uint32Vector | null = null;
    let rejected: uint32 | null = null;
    let rejectedArgument: uint32 = 0;
    for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
        const declaration = family.at(slot);
        const definition = syntax.definition(declaration.index());
        if (syntax.parameterCount(definition) !== count) continue;
        if (!headers.resolved(declaration)) return null;
        if (syntax.typeParameterCount(definition) !== 0) {
            reports.report(Finding.unselected(syntax.span(syntax.child(call, 0)), syntax.span(syntax.child(definition, 0))));
            return null;
        }
        const signature = headers.callableType(declaration);
        const wrong = mismatch(syntax, call, builder, types, signature, literals, reports);
        if (reports.stopped()) return null;
        if (wrong !== null) {
            if (rejected === null) {
                rejected = slot;
                rejectedArgument = wrong;
            }
            continue;
        }
        if (winner === null) {
            winner = slot;
            continue;
        }
        if (applicable === null) {
            applicable = new Uint32Vector(family.count());
            applicable.append(winner);
        }
        applicable.append(slot);
        const current = headers.callableType(family.at(winner));
        if (dominates(syntax, call, builder, types, signature, current, literals, reports)) winner = slot;
        if (reports.stopped()) return null;
    }
    if (winner === null) {
        if (rejected === null) {
            const first = syntax.definition(family.at(0).index());
            reports.report(Finding.callArity(site, syntax.span(syntax.child(first, 0)), syntax.parameterCount(first), count));
        } else {
            const failed = family.at(rejected);
            reports.report(wrongArgument(syntax, call, builder, types, headers.callableType(failed), rejectedArgument,
                syntax.definition(failed.index()), literals));
        }
        return null;
    }
    const declaration = family.at(winner);
    const signature = headers.callableType(declaration);
    if (applicable !== null) {
        for (let index: uint32 = 0; index < applicable.count(); index += 1) {
            const slot = applicable.at(index);
            if (slot === winner) continue;
            const other = family.at(slot);
            if (dominates(syntax, call, builder, types, signature, headers.callableType(other), literals, reports)) continue;
            if (!reports.stopped()) {
                const name = syntax.child(syntax.definition(other.index()), 0);
                reports.report(Finding.ambiguousCall(site, syntax.span(name)));
            }
            return null;
        }
    }
    return new NamedFunction("FunctionTarget", signature, declaration, winner);
}

function scalarOrCopy(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, types: mut<Types>, operation: Scalar | CopyOperation,
    literals: PendingOperands | null, reports: mut<Reports>): ConversionTarget | CopyTarget | null {
    const count = syntax.argumentCount(call);
    if (!reports.admitWork("candidate", 1, syntax.span(call))) return null;
    if (count !== 1) {
        reports.report(Finding.callArity(syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
        return null;
    }
    const node = syntax.child(call, 1);
    const literal = literals?.at(1) ?? null;
    if (literal !== null) {
        const input = operation.kind === "Scalar" ? types.primitive(literal.conversionInput(operation.domain)) : null;
        if (!literal.commit(syntax, builder, types, node, input, reports)) return null;
    }
    const argument = argumentType(builder, node);
    const parameters = new ParameterList();
    parameters.append(argument, "ReadArgument");
    if (operation.kind === "CopyOperation") {
        if (!supportsCopy(types, argument, "Copyable", reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.capability("CAP04", syntax.span(node), syntax.span(syntax.child(call, 0))));
            return null;
        }
        return new CopyTarget(types.callable(parameters, argument), operation);
    }
    const kind = types.kind(argument);
    const source = numeric(kind);
    if (source === null) {
        reports.report(Finding.mismatch("CALL03", syntax.span(node), syntax.span(syntax.child(call, 0)), "Numeric", kind));
        return null;
    }
    const signature = types.callable(parameters, types.primitive(operation.domain));
    return new ConversionTarget(signature, operation, conversionRule(source, operation.domain));
}

function commitArguments(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, types: mut<Types>, signature: TypeId,
    literals: PendingOperands | null, reports: mut<Reports>): boolean {
    if (literals === null) return true;
    const first = syntax.firstArgument(call);
    for (let slot = first; slot < syntax.childCount(call); slot += 1) {
        const literal = literals.at(slot);
        if (literal === null) continue;
        const destination = types.parameterType(signature, slot - first);
        if (!literal.commit(syntax, builder, types, syntax.child(call, slot), destination, reports)) return false;
    }
    return true;
}

function argumentsReady(syntax: Syntax, call: NodeId, builder: BodyBuilder, literals: PendingOperands | null): boolean {
    for (let index = syntax.firstArgument(call); index < syntax.childCount(call); index += 1) {
        if ((literals === null || literals.at(index) === null) && builder.action(syntax.child(call, index)) === null) return false;
    }
    return true;
}

function typeTest(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, call: NodeId,
    operation: PatternOperation, literals: PendingOperands | null, reports: mut<Reports>): TypeTest | null {
    if (!reports.admitWork("candidate", 1, syntax.span(call))) return null;
    const count = syntax.argumentCount(call);
    const callee = syntax.span(syntax.child(call, 0));
    if (count !== 1) {
        reports.report(Finding.callArity(syntax.span(call), callee, 1, count));
        return null;
    }
    const list = syntax.typeArguments(call);
    if (list === null || syntax.childCount(list) !== 1) {
        reports.report(Finding.arity(list === null ? callee : syntax.span(list), callee, 1,
            list === null ? 0 : syntax.childCount(list)));
        return null;
    }
    const types = headers.types();
    const annotation = syntax.child(list, 0);
    const pattern = headers.typeAt(annotation);
    if (pattern === null) return null;
    if (types.kind(pattern) === "Void") {
        reports.report(Finding.simple("SIG01", syntax.span(annotation)));
        return null;
    }
    const node = syntax.argument(call, 0);
    const literal = literals?.at(syntax.firstArgument(call)) ?? null;
    if (literal !== null && !literal.commit(syntax, builder, types, node, null, reports)) return null;
    const subject = argumentType(builder, node);
    if (types.kind(subject) === "Void") {
        reports.report(Finding.mismatch("CALL03", syntax.span(node), callee, "Value", "Void"));
        return null;
    }
    const parameters = new ParameterList();
    parameters.append(subject, "ReadArgument");
    const result = types.primitive("Boolean");
    const target = new PatternTarget(types.callable(parameters, result), operation, pattern);
    commitCallee(syntax, call, builder, target);
    return new TypeTest(result, target);
}

export function checkCall(syntax: Syntax, headers: Headers, builder: mut<BodyBuilder>, call: NodeId,
    named: NamedCallee | null, literals: PendingOperands | null, checked: boolean, protectedOperation: boolean,
    reports: mut<Reports>): TypeTest | SourceCall | MethodCall | ValueCall | ExplicitCopy | Conversion | OverflowAction | null {
    if (!argumentsReady(syntax, call, builder, literals)) return null;
    if (named?.kind === "PatternOperation") return typeTest(syntax, headers, builder, call, named, literals, reports);
    const explicit = syntax.typeArguments(call);
    if (explicit !== null) {
        const callee = syntax.span(syntax.child(call, 0));
        if (named?.kind === "Family") {
            for (let slot: uint32 = 0; slot < named.count(); slot += 1) {
                const definition = syntax.definition(named.at(slot).index());
                if (syntax.typeParameterCount(definition) !== 0) {
                    reports.report(Finding.unselected(callee, syntax.span(syntax.definitionName(definition))));
                    return null;
                }
            }
        }
        reports.report(Finding.arity(syntax.span(explicit), callee, 0, syntax.childCount(explicit)));
        return null;
    }
    if (named === null) {
        const value = checkValue(syntax, call, builder, headers.types(), literals, reports);
        if (value === null || !commitArguments(syntax, call, builder, headers.types(), value.kind === "MethodCall" ? value.target.type : value.signature, literals, reports)) return null;
        return value;
    }
    if (named.kind === "OverflowScope") {
        const count = syntax.argumentCount(call);
        if (!reports.admitWork("candidate", 1, syntax.span(call))) return null;
        if (count !== 1) {
            reports.report(Finding.callArity(syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
            return null;
        }
        if (!protectedOperation) {
            reports.report(Finding.simple("NUM03", syntax.span(call)));
            return null;
        }
        const type = argumentType(builder, syntax.child(call, 1));
        commitCallee(syntax, call, builder, new OverflowAction("OverflowTarget", named, type));
        return new OverflowAction("CheckOverflow", named, type);
    }
    const target = named.kind !== "Family" ? scalarOrCopy(syntax, call, builder, headers.types(), named, literals, reports)
        : select(syntax, call, builder, headers, named, literals, reports);
    if (target === null) return null;
    if (named.kind === "Family" && !commitArguments(syntax, call, builder, headers.types(), target.type, literals, reports)) return null;
    commitCallee(syntax, call, builder, target);
    const result = headers.types().resultType(target.type);
    if (target.kind === "CopyTarget") return new ExplicitCopy(result, target);
    return target.kind === "ConversionTarget" ? new Conversion(result, target, checked) : new SourceCall(result, target);
}

function commitCallee(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>,
    target: PatternTarget | CopyTarget | ConversionTarget | NamedFunction | OverflowAction): void {
    let callee = syntax.child(call, 0);
    while (syntax.kind(callee) === "GroupedExpression") {
        builder.decide(callee, new EvaluationAction("Group", target.type));
        callee = syntax.child(callee, 0);
    }
    builder.decide(callee, target);
}
