import { constructResource } from "./resources.js";
import { extractable, ownedRoot } from "./fragments.js";
import { arrayTarget, checkArray, checkFactory } from "./collections.js";
import type { LocalFlow } from "./locals.js";
import { partition } from "../types/patterns.js";
import type { Family } from "../binding/links.js";
import type { Bindings } from "../binding/scopes.js";
import { unreachable, conversionRule, type Collection, type ComptimeOperation, type CopyOperation, type MoveOperation, type UnsafeOperation, type OverflowScope, type PatternOperation, type Scalar } from "../model/core.js";
import { type DeclarationId, type NodeId, sameDeclarationId, type TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { readPassing, numeric, ParameterList, TypeList, type Types } from "../types/formation.js";
import { supportsCopy } from "../types/relations.js";
import { type Alternatives, argumentType, argumentsReady, type Candidates, commitArguments, commitSelection, mismatch, rankCandidates } from "./selection.js";
import type { Candidate } from "./inference.js";
import type { PendingOperands } from "./literals.js";
import type { BodyBuilder } from "./contexts.js";
import { type ResourceBuild, ResourceCall, type ArrayBuild, type FinFrom, CollectionHead, Comptime, ComptimeTarget, Construction, CopyTarget, ExplicitCopy, ExplicitMove, MoveClosure, MoveTarget, Conversion, ConversionTarget, EvaluationAction, Initializer, MethodCall, MethodSelection, NamedFunction, OverflowAction, PatternTarget, TypeTest, ExternalCall, UnsafeAction, SourceCall, ValueCall } from "./operations.js";

export type Intrinsic = UnsafeOperation | ComptimeOperation | PatternOperation | CopyOperation | MoveOperation | Scalar | OverflowScope | Collection;

export function constructionTarget(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, headers: mut<Headers>,
    builder: mut<BodyBuilder>, reports: mut<Reports>): Construction | ArrayBuild | ResourceBuild | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const value = bindings.expressionValue(owner, name);
    if (value === null) return bindings.missingValue(name, reports);
    if (value !== "Absence" && value.kind === "Resource") {
        return constructResource(syntax, headers, builder, node, value, reports);
    }
    if (value !== "Absence" && value.kind === "Collection" && value.name === "FixedArray") {
        return arrayTarget(syntax, headers, builder, node, value, reports);
    }
    if (value === "Absence" || value.kind !== "Constructor") {
        const original = value === "Absence" ? null : value.kind === "Family" ? bindings.nameNode(value.first)
            : value.kind === "Constant" ? bindings.nameNode(value.owner)
            : value.kind === "Local" ? syntax.child(value.declaration, 0)
            : value.kind === "StaticParameter" ? syntax.child(value.binder, 0)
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
        && !sameDeclarationId(bindings.parent(owner), value.owner)) {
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
    let type = headers.declaredType(syntax, value.owner);
    if (supplied !== 0) {
        if (!reports.admitWork("substitution", supplied, syntax.span(target))) return null;
        let argumentsList = new TypeList();
        for (let index: uint32 = 0; index < supplied; index += 1) {
            const argument = headers.typeAt(syntax.child(target, index + 1));
            if (argument === null) return null;
            if (headers.types().constructorArity(argument) !== headers.types().binderArity(value.owner, index)) return null;
            const reason = headers.requirement(value.owner, index);
            if (reason !== null && headers.types().kind(argument) === "Void") {
                reports.report(reason.missing(syntax.span(syntax.child(target, index + 1))));
                return null;
            }
            headers.forwardRequirement(value.owner, index, argument, syntax.span(syntax.child(target, index + 1)));
            argumentsList.append(argument);
        }
        type = headers.editTypes().nominal(value.owner, argumentsList, "Nominal");
    }
    builder.decide(name, new EvaluationAction("ConstructorName", type));
    builder.decide(target, new EvaluationAction("ConstructorTarget", type));
    if (initializer === null) return new Construction(type, null);
    if (!builder.preparation.requireHeader(syntax, headers.inputs, initializer, target, reports)) return null;
    if (!headers.resolved(syntax, initializer)) return null;
    const declared = headers.callableType(syntax, initializer);
    const signature = builder.substitutions.member(headers.editTypes(), type, declared, reports, syntax.span(target));
    return signature === null ? null : new Construction(type, new Initializer(initializer, signature));
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, node: NodeId, builder: mut<BodyBuilder>,
    target: Construction | ArrayBuild | ResourceBuild | null, literals: PendingOperands | null, reports: mut<Reports>): Construction | ArrayBuild | ResourceBuild | null {
    if (target !== null && target.kind === "ResourceBuild") {
        if (!argumentsReady(syntax, node, builder, literals)) return null;
        const wrong = mismatch(syntax, node, builder, headers, target.signature, null, literals, reports, null);
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (wrong !== null) {
            reports.report(wrong.finding(syntax));
            return null;
        }
        return commitArguments(syntax, node, builder, headers, target.signature, literals, reports) ? target : null;
    }
    if (target !== null && target.kind !== "Construct") return checkArray(syntax, headers, builder, node, target, literals, reports);
    if (target === null || target.initializer === null) return target;
    if (!argumentsReady(syntax, node, builder, literals)) return null;
    const signature = target.initializer.signature;
    const definition = bindings.definition(target.initializer.declaration);
    const wrong = mismatch(syntax, node, builder, headers, signature, definition, literals, reports, null);
    if (reports.stopped() || builder.preparation.pending()) return null;
    if (wrong !== null) {
        reports.report(wrong.finding(syntax));
        return null;
    }
    if (!commitArguments(syntax, node, builder, headers, signature, literals, reports)) return null;
    if (syntax.isTemplate(target.initializer.declaration.index())) builder.demand(syntax, node);
    return target;
}

export function namedCallee(syntax: Syntax, bindings: Bindings, owner: DeclarationId, call: NodeId,
    reports: mut<Reports>): Family | Intrinsic | null {
    const binding = bindings.callTarget(owner, call);
    if (binding === null) return bindings.finFactory(owner, call);
    if (binding === "Absence") return null;
    if (binding.kind === "Family") return reports.admitWork("candidate", binding.count(), syntax.span(call)) ? binding : null;
    if (binding.kind === "Scalar" || binding.kind === "PatternOperation" || binding.kind === "CopyOperation"
        || binding.kind === "MoveOperation" || binding.kind === "ComptimeOperation" || binding.kind === "OverflowScope"
        || binding.kind === "UnsafeOperation") {
        return binding;
    }
    if (binding.kind === "Parameter" || binding.kind === "StaticParameter" || binding.kind === "Local"
        || binding.kind === "Constructor" || binding.kind === "Constant" || binding.kind === "Collection"
        || binding.kind === "Resource" || binding.kind === "OperatorTable" || binding.kind === "ReferenceDecorator"
        || binding.kind === "DropDecorator" || binding.kind === "FinishDecorator") {
        return null;
    }
    return unreachable(binding.kind);
}

export function fixedInput(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId, callee: Intrinsic | null,
    candidates: Candidates | null, child: uint32, reports: mut<Reports>): TypeId | null {
    if (child === 0) return null;
    let signature: TypeId;
    if (callee !== null) return callee.kind === "Collection" ? headers.editTypes().primitive("UInt32") : null;
    if (candidates === null) {
        const value = builder.action(syntax.child(call, 0));
        if (value === null || headers.types().kind(value.type) !== "Callable") return null;
        signature = value.type;
    } else {
        if (candidates.count() !== 1) return null;
        const only = candidates.at(builder.bindings, 0);
        const definition = syntax.definition(only.index());
        if (syntax.typeParameterCount(definition) !== 0 || syntax.parameterCount(definition) !== syntax.argumentCount(call)) return null;
        if (!builder.preparation.requireHeader(syntax, headers.inputs, only, call, reports) || !headers.resolved(syntax, only)) return null;
        signature = candidates.signature(syntax, headers, 0, only);
    }
    if (headers.types().parameterCount(signature) !== syntax.argumentCount(call)) return null;
    return headers.types().parameterType(signature, child - syntax.firstArgument(call));
}

function checkValue(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>,
    literals: PendingOperands | null, reports: mut<Reports>): ValueCall | null {
    const callee = syntax.child(call, 0);
    const signature = builder.actionType(callee);
    if (signature === null) return null;
    const kind = headers.types().kind(signature);
    if (kind !== "Callable") {
        reports.report(Finding.mismatch("CALL01", syntax.span(callee), null, "Callable", kind));
        return null;
    }
    const count = headers.types().parameterCount(signature);
    const supplied = syntax.argumentCount(call);
    if (count !== supplied) {
        reports.report(Finding.callArity(syntax.span(call), syntax.span(callee), count, supplied));
        return null;
    }
    const wrong = mismatch(syntax, call, builder, headers, signature, null, literals, reports, null);
    if (reports.stopped() || builder.preparation.pending()) return null;
    if (wrong !== null) {
        reports.report(wrong.finding(syntax));
        return null;
    }
    const result = headers.types().resultType(signature);
    return new ValueCall(result, signature);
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
    if (literals !== null && literals.hasLiteral(1)) {
        const literal = literals.literal(1);
        const input = operation.kind === "Scalar" ? types.primitive(literal.conversionInput(operation.domain)) : null;
        if (!literal.commit(syntax, builder, types, node, input, reports)) return null;
    }
    const argument = argumentType(builder, node);
    let parameters = new ParameterList();
    parameters.append(argument, readPassing);
    if (operation.kind === "CopyOperation") {
        if (!builder.preparation.trial() && !supportsCopy(types, argument, "Copyable", reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.capability("CAP04", syntax.span(node), syntax.span(syntax.child(call, 0))));
            return null;
        }
        const binding = types.ownedBinding();
        return new CopyTarget(types.callable(parameters, argument, binding), operation);
    }
    const kind = types.kind(argument);
    const source = numeric(kind);
    if (source === null) {
        reports.report(Finding.mismatch("CALL03", syntax.span(node), syntax.span(syntax.child(call, 0)), "Numeric", kind));
        return null;
    }
    const target = types.primitive(operation.domain);
    const binding = types.ownedBinding();
    const signature = types.callable(parameters, target, binding);
    return new ConversionTarget(signature, operation, conversionRule(source, operation.domain));
}

function typeTest(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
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
    const annotation = syntax.child(list, 0);
    const pattern = headers.typeAt(annotation);
    if (pattern === null) return null;
    if (headers.types().kind(pattern) === "Void") {
        reports.report(Finding.simple("SIG01", syntax.span(annotation)));
        return null;
    }
    const node = syntax.argument(call, 0);
    const slot = syntax.firstArgument(call);
    if (literals !== null && literals.hasLiteral(slot)
        && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), node, null, reports)) return null;
    const subject = argumentType(builder, node);
    if (headers.types().kind(subject) === "Void") {
        reports.report(Finding.mismatch("CALL03", syntax.span(node), callee, "Value", "Void"));
        return null;
    }
    let parameters = new ParameterList();
    parameters.append(subject, readPassing);
    const result = headers.editTypes().primitive("Boolean");
    const cases = partition(headers.editTypes(), subject, pattern, reports, syntax.span(annotation));
    if (cases === null) return null;
    const binding = headers.types().ownedBinding();
    const target = new PatternTarget(headers.editTypes().callable(parameters, result, binding), operation, pattern);
    commitCallee(syntax, call, builder, target);
    return new TypeTest(result, target, cases);
}

function checkOverload(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
    candidates: Candidates, acknowledgement: NodeId | null, literals: PendingOperands | null, alternatives: mut<Alternatives | null>,
    locals: mut<LocalFlow>, reports: mut<Reports>): ExternalCall | MethodCall | SourceCall | null {
    if (alternatives !== null && alternatives.selected !== null) {
        return commitOverload(syntax, bindings, headers, builder, call, candidates, acknowledgement, literals,
            alternatives.selected, true, reports);
    }
    const winner = rankCandidates(syntax, call, builder, headers, candidates, literals, alternatives, locals, reports);
    if (winner === null) return null;
    return commitOverload(syntax, bindings, headers, builder, call, candidates, acknowledgement, literals, winner, false, reports);
}

function commitOverload(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
    candidates: Candidates, acknowledgement: NodeId | null, literals: PendingOperands | null, winner: Candidate,
    previewed: boolean, reports: mut<Reports>): ExternalCall | MethodCall | SourceCall | null {
    if (!commitSelection(syntax, call, builder, headers, candidates, literals, winner, previewed, reports)) return null;
    const declaration = candidates.at(builder.bindings, winner.position);
    const signature = winner.signature;
    const supplied = syntax.typeArguments(call);
    if (supplied !== null && winner.actuals !== null) {
        for (let slot: uint32 = 0; slot < syntax.childCount(supplied); slot += 1) {
            const term = syntax.child(supplied, slot);
            if (syntax.staticLiteral(term) || builder.inputSource(term) !== null) {
                const role = headers.types().binderDomain(declaration, slot) === null ? "TypeName" : "StaticArgument";
                builder.decide(term, new EvaluationAction(role, headers.types().substitutionArgument(winner.actuals, slot)));
            }
        }
    }
    if (syntax.kind(bindings.definition(declaration)) === "ExternalFunction") {
        const definition = bindings.definition(declaration);
        const position = headers.external.lookup(definition);
        if (position === null) return null;
        const contract = syntax.external(position);
        if (!builder.preparation.trial() && contract.unsafe() !== (acknowledgement !== null)) {
            reports.report(Finding.external(contract.unsafe() ? "UNSAFE01" : "UNSAFE02", syntax.span(call),
                syntax.span(bindings.nameNode(declaration))));
            return null;
        }
        const target = new NamedFunction("ExternalTarget", signature, declaration, winner.position, winner.actuals);
        commitCallee(syntax, call, builder, target);
        return new ExternalCall(headers.types().resultType(signature), target, acknowledgement);
    }
    if (syntax.isTemplate(declaration.index())) builder.demand(syntax, call);
    if (candidates.hasMethods()) {
        const method = candidates.method(winner.position);
        const target = winner.actuals === null ? method : new MethodSelection("MethodTarget", signature, declaration,
            method.base, method.access, method.bound, winner.actuals);
        const name = syntax.child(syntax.ungroup(syntax.child(call, 0)), 1);
        builder.decide(name, new MethodSelection("MethodName", signature, declaration, target.base, target.access, target.bound, winner.actuals));
        commitCallee(syntax, call, builder, target);
        return new MethodCall(headers.types().resultType(signature), target);
    }
    const target = new NamedFunction("FunctionTarget", signature, declaration, winner.position, winner.actuals);
    commitCallee(syntax, call, builder, target);
    return new SourceCall(headers.types().resultType(signature), target);
}

export function checkCall(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId, builder: mut<BodyBuilder>, call: NodeId,
    named: Intrinsic | null, candidates: Candidates | null, acknowledgement: NodeId | null, literals: PendingOperands | null,
    expected: TypeId | null, checked: boolean, protectedOperation: boolean,
    alternatives: mut<Alternatives | null>, locals: mut<LocalFlow>, reports: mut<Reports>): Comptime | TypeTest | ResourceCall | ExternalCall | UnsafeAction | SourceCall | MethodCall | ValueCall | ExplicitCopy | ExplicitMove | MoveClosure | Conversion | OverflowAction | FinFrom | null {
    if (named !== null && named.kind === "UnsafeOperation") {
        let input = syntax.argument(call, 0);
        const arrow = syntax.ungroup(input);
        const body = syntax.ungroup(syntax.arrowBody(arrow));
        const operation = builder.action(body);
        if (operation === null) return null;
        if (operation.kind !== "ExternalCall" || (operation.acknowledgement === null || operation.acknowledgement.index() !== call.index())) {
            reports.report(Finding.external("UNSAFE02", syntax.span(body), syntax.span(call)));
            return null;
        }
        const result = operation.type;
        while (syntax.kind(input) === "GroupedExpression") {
            builder.decide(input, new EvaluationAction("Group", result));
            input = syntax.child(input, 0);
        }
        builder.decide(arrow, new EvaluationAction("Acknowledgement", result));
        commitCallee(syntax, call, builder, new UnsafeAction("UnsafeTarget", result, named));
        return new UnsafeAction("Unsafe", result, named);
    }
    if (!argumentsReady(syntax, call, builder, literals)) return null;
    if (named !== null && named.kind === "Collection") {
        const factory = checkFactory(syntax, headers, builder, call, named, literals, reports);
        if (factory === null) return null;
        const member = syntax.ungroup(syntax.child(call, 0));
        commitCallee(syntax, member, builder, new CollectionHead("FinQualifier", headers.editTypes().primitive("Void"), named));
        builder.decide(syntax.child(member, 1), new CollectionHead("FinFactoryName", factory.target.type, named));
        commitCallee(syntax, call, builder, factory.target);
        return factory;
    }
    if (named !== null && named.kind === "PatternOperation") return typeTest(syntax, headers, builder, call, named, literals, reports);
    if (candidates !== null) {
        return checkOverload(syntax, bindings, headers, builder, call, candidates, acknowledgement, literals, alternatives, locals, reports);
    }
    const explicit = syntax.typeArguments(call);
    if (explicit !== null) {
        const callee = syntax.span(syntax.child(call, 0));
        reports.report(Finding.arity(syntax.span(explicit), callee, 0, syntax.childCount(explicit)));
        return null;
    }
    if (named === null) {
        const value = checkValue(syntax, call, builder, headers, literals, reports);
        if (value === null || !commitArguments(syntax, call, builder, headers, value.signature, literals, reports)) return null;
        const target = builder.action(syntax.ungroup(syntax.child(call, 0)));
        return target !== null && target.kind === "ResourceTarget" ? new ResourceCall(value.type, target) : value;
    }
    if (named.kind === "OverflowScope" || named.kind === "ComptimeOperation" || named.kind === "MoveOperation") {
        const count = syntax.argumentCount(call);
        if (!reports.admitWork("candidate", 1, syntax.span(call))) return null;
        if (count !== 1) {
            reports.report(Finding.callArity(syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
            return null;
        }
        const input = syntax.argument(call, 0);
        if (named.kind === "MoveOperation") {
            const slot = syntax.firstArgument(call);
            const trial = builder.preparation.trial();
            if (trial && literals !== null && literals.hasLiteral(slot)
                && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), input, null, reports)) return null;
            const operand = builder.action(syntax.ungroup(input));
            if (operand !== null && operand.kind === "Closure") {
                const target = new MoveTarget(operand.type, named);
                commitCallee(syntax, call, builder, target);
                return new MoveClosure(target);
            }
            if (!trial) {
                const root = operand === null ? null : ownedRoot(syntax, bindings, headers, owner, builder, operand);
                if (operand !== null && operand.kind === "Receiver" && bindings.hasDecorator(owner, "FinishDecorator")) {
                    reports.report(Finding.release("FINISH03", syntax.span(input), syntax.span(bindings.definition(owner))));
                    return null;
                }
                if (operand !== null && root !== null) {
                    const storage = operand.kind === "ParameterRead" || operand.kind === "LocalRead" ? operand.storage : operand.type;
                    if (!locals.writes.consumeRoot(root, storage, syntax.span(input), reports)) return null;
                } else if (operand !== null && operand.kind === "FieldRead" && operand.place !== null
                    && extractable(syntax, bindings, headers, owner, builder, input, reports)) {
                    const terminal = locals.resources !== null && locals.resources.terminal(operand.place);
                    if (!locals.writes.extract(operand.place, syntax.span(input), syntax.span(bindings.nameNode(operand.field)), reports, terminal)) return null;
                } else {
                    if (!reports.stopped()) reports.report(Finding.access("MOVE01", syntax.span(input), syntax.span(syntax.child(call, 0))));
                    return null;
                }
            }
            if (operand === null) return null;
            const target = new MoveTarget(operand.type, named);
            commitCallee(syntax, call, builder, target);
            return new ExplicitMove(target, locals.writes.live());
        }
        if (named.kind === "ComptimeOperation") {
            const slot = syntax.firstArgument(call);
            if (literals !== null && literals.hasLiteral(slot)
                && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), input, expected, reports)) return null;
            const target = new ComptimeTarget(named, argumentType(builder, input));
            commitCallee(syntax, call, builder, target);
            return new Comptime(target);
        }
        if (!protectedOperation) {
            reports.report(Finding.simple("NUM03", syntax.span(call)));
            return null;
        }
        const type = argumentType(builder, input);
        commitCallee(syntax, call, builder, new OverflowAction("OverflowTarget", named, type));
        return new OverflowAction("CheckOverflow", named, type);
    }
    const target = scalarOrCopy(syntax, call, builder, headers.editTypes(), named, literals, reports);
    if (target === null) return null;
    commitCallee(syntax, call, builder, target);
    const result = headers.types().resultType(target.type);
    if (target.kind === "CopyTarget") return new ExplicitCopy(result, target);
    return new Conversion(result, target, checked);
}

function commitCallee(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>,
    target: UnsafeAction | CollectionHead | ComptimeTarget | MethodSelection | PatternTarget | CopyTarget | MoveTarget | ConversionTarget | NamedFunction | OverflowAction): void {
    const site = builder.groups(syntax, syntax.child(call, 0), target.type);
    builder.decide(site, target);
}
