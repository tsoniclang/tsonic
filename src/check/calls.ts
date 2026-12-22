import { is, move, type mut, type uint32 } from "../platform/core.js";
import { type ClassValue, type BinderValue, type LocalValue, type ParameterValue, firstSource } from "../names/symbol.js";
import { explicitCopy, supportsCopy } from "../types/relations.js";
import { Kind, scalarDomain, kindBoolean, kindCallable, kindNominal, kindUInt32, kindVoid, numeric,
    conversionRule } from "../types/domains.js";
import { libraryFixedArray } from "../names/standard.js";
import { legacyArgument, legacyArgumentCount, legacyArrowBody, legacyFirstArgument, legacyIsTemplate,
    legacyKind, legacyParameter, legacyParameterCount, legacyRestricted, legacySpelling, legacyStaticLiteral,
    legacyTypeArguments, legacyTypeParameterCount, legacyUngroup, formExternalFunction,
    formGroupedExpression } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeCandidate, chargeSubstitution } from "../diagnostics/dimensions.js";
import { issueCALL01, issueCALL02, issueCALL03, issueCALL05, issueCAP04, issueFIELD02, issueFINISH03,
    issueMOVE01, issueNUM03, issueSIG01, issueSIG03, issueUNSAFE01, issueUNSAFE02 } from "../diagnostics/codes.js";
import { typeName } from "../types/type-names.js";
import { actAcknowledgement, actCheckOverflow, actClosure, actConstruct, actConstructorName, actConstructorTarget,
    actCopyTarget, actExternalCall, actExternalTarget, actFieldRead, actFinFactoryName, actFinQualifier,
    actFunctionTarget, actGroup, actLocalRead, actMethodName, actMethodTarget, actOverflowTarget, actParameterRead,
    actReceiver, actResourceBuild, actResourceTarget, actStaticArgument, actTypeName, actUnsafe, actUnsafeTarget } from "./action-kinds.js";
import { constructResource } from "./resources.js";
import { extractable, ownedRoot } from "./fragments.js";
import { arrayTarget, checkArray, checkFactory } from "./collections.js";
import type { LocalFlow } from "./locals.js";
import { partition } from "../types/patterns.js";
import type { Bindings } from "../names/scopes.js";
import { type CoreDeclaration } from "../names/core.js";
import { type DeclarationId, sameDeclarationId } from "../names/declaration.js";
import { type TypeId, type TypeDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { readPassing, ParameterList } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import { type Alternatives, argumentType, argumentsReady, type Candidates, commitArguments, commitSelection, mismatch, rankCandidates } from "./selection.js";
import type { Candidate } from "./inference.js";
import type { PendingOperands } from "./literals.js";
import type { BodyBuilder } from "./contexts.js";
import type { Action } from "./action-columns.js";
import { CollectionHead, ComptimeTarget, CopyTarget, MoveTarget, ConversionTarget, Initializer, type ResourceTarget } from "./storage-actions.js";
import { evaluation, MethodSelection, NamedFunction, PatternTarget, ValueCall } from "./call-actions.js";

export type Intrinsic = CoreDeclaration;

export function constructionTarget(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, headers: mut<Headers>,
    builder: mut<BodyBuilder>, reports: mut<Reports>): Action | null {
    const target = syntax.child(node, 0);
    const name = syntax.child(target, 0);
    const binding = bindings.expressionValue(owner, name);
    if (binding === null) return bindings.missingValue(name, reports);
    const value = bindings.coreValue(binding);
    if (value !== null && value.isResource()) {
        return constructResource(syntax, headers, builder, node, value, reports);
    }
    if (value !== null && value.isCollection() && value.denotes(libraryFixedArray)) {
        return arrayTarget(syntax, headers, builder, node, value, reports);
    }
    const classOwner = is<ClassValue>(binding) ? binding.owner : null;
    if (classOwner === null) {
        const first = firstSource(binding);
        const site = is<LocalValue>(binding) ? binding.site : is<BinderValue>(binding) ? binding.site : null;
        const slot = is<ParameterValue>(binding) ? binding.slot : null;
        const original = first !== null ? bindings.nameNode(first)
            : site !== null ? syntax.child(site, 0)
            : slot !== null ? syntax.child(legacyParameter(syntax, bindings.definition(owner), slot), 0) : null;
        reports.report(Finding.expectedName(issueCALL05, syntax.span(name),
            original === null ? null : syntax.span(original), "Constructor", legacySpelling(syntax, name)));
        return null;
    }
    const declaration = bindings.definition(classOwner);
    const origin = syntax.span(bindings.nameNode(classOwner));
    const required = legacyTypeParameterCount(syntax, declaration);
    const supplied = syntax.childCount(target) - 1;
    if (required !== supplied) {
        reports.report(Finding.difference(issueSIG03, syntax.span(target), origin, required, supplied));
        return null;
    }
    const initializer = bindings.initializer(classOwner);
    if (initializer !== null && legacyRestricted(syntax, bindings.definition(initializer))
        && !sameDeclarationId(bindings.parent(owner), classOwner)) {
        reports.report(Finding.plain(issueFIELD02, syntax.span(name), syntax.span(bindings.nameNode(initializer))));
        return null;
    }
    const count = syntax.childCount(node) - 1;
    const arity: uint32 = initializer === null ? 0 : legacyParameterCount(syntax, bindings.definition(initializer));
    if (count !== arity) {
        const declared = initializer === null ? origin : syntax.span(bindings.nameNode(initializer));
        reports.report(Finding.difference(issueCALL02, syntax.span(node), declared, arity, count));
        return null;
    }
    let type = headers.declaredType(syntax, classOwner);
    if (supplied !== 0) {
        if (!reports.admitWork(chargeSubstitution, supplied, syntax.span(target))) return null;
        let argumentsList = new IdList<TypeDomain>();
        for (let index: uint32 = 0; index < supplied; index += 1) {
            const argument = headers.typeAt(syntax.child(target, index + 1));
            if (argument === null) return null;
            if (headers.types().constructorArity(argument) !== headers.types().bounds.binderArity(classOwner, index)) return null;
            const reason = headers.requirement(classOwner, index);
            if (reason !== null && headers.types().kind(argument).same(kindVoid)) {
                reports.report(reason.missing(syntax.span(syntax.child(target, index + 1))));
                return null;
            }
            headers.forwardRequirement(classOwner, index, argument, syntax.span(syntax.child(target, index + 1)));
            argumentsList.append(argument);
        }
        type = headers.editTypes().nominal(classOwner, argumentsList, kindNominal);
    }
    builder.decide(name, evaluation(actConstructorName, type));
    builder.decide(target, evaluation(actConstructorTarget, type));
    if (initializer === null) return builder.output.ops.addConstruction(type, null);
    if (!builder.preparation.requireHeader(syntax, headers.inputs, initializer, target, reports)) return null;
    if (!headers.resolved(syntax, initializer)) return null;
    const declared = headers.callableType(syntax, initializer);
    const signature = builder.substitutions.member(headers.editTypes(), type, declared, reports, syntax.span(target));
    return signature === null ? null : builder.output.ops.addConstruction(type, new Initializer(initializer, signature));
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, node: NodeId, builder: mut<BodyBuilder>,
    target: Action | null, literals: PendingOperands | null, reports: mut<Reports>): Action | null {
    if (target !== null && target.kind.same(actResourceBuild)) {
        if (!argumentsReady(syntax, node, builder, literals)) return null;
        const signature = builder.output.ops.resource.get(target).signature;
        const wrong = mismatch(syntax, node, builder, headers, signature, null, literals, reports, null);
        if (reports.stopped() || builder.preparation.pending()) return null;
        if (wrong !== null) {
            reports.report(wrong.finding(syntax));
            return null;
        }
        return commitArguments(syntax, node, builder, headers, signature, literals, reports) ? target : null;
    }
    if (target !== null && !target.kind.same(actConstruct)) return checkArray(syntax, headers, builder, node, target, literals, reports);
    if (target === null) return null;
    const initializer = builder.output.ops.construction.get(target).initializer;
    if (initializer === null) return target;
    if (!argumentsReady(syntax, node, builder, literals)) return null;
    const signature = initializer.signature;
    const definition = bindings.definition(initializer.declaration);
    const wrong = mismatch(syntax, node, builder, headers, signature, definition, literals, reports, null);
    if (reports.stopped() || builder.preparation.pending()) return null;
    if (wrong !== null) {
        reports.report(wrong.finding(syntax));
        return null;
    }
    if (!commitArguments(syntax, node, builder, headers, signature, literals, reports)) return null;
    if (legacyIsTemplate(syntax, initializer.declaration.position)) builder.demand(syntax, node);
    return target;
}

export function intrinsicCallee(binding: CoreDeclaration | null): Intrinsic | null {
    if (binding === null) return null;
    if (binding.isScalar() || binding.isPatternOperation() || binding.isCopyOperation()
        || binding.isMoveOperation() || binding.isComptimeOperation() || binding.isOverflowScope()
        || binding.isUnsafeOperation()) {
        return binding;
    }
    return null;
}

export function fixedInput(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId, callee: Intrinsic | null,
    candidates: Candidates | null, child: uint32, reports: mut<Reports>): TypeId | null {
    if (child === 0) return null;
    let signature: TypeId;
    if (callee !== null) return callee.isCollection() ? headers.editTypes().primitive(kindUInt32) : null;
    if (candidates === null) {
        const value = builder.action(syntax.child(call, 0));
        if (value === null || !headers.types().kind(value.type).same(kindCallable)) return null;
        signature = value.type;
    } else {
        if (candidates.count() !== 1) return null;
        const only = candidates.at(builder.bindings, 0);
        const definition = syntax.definition(only.position);
        if (legacyTypeParameterCount(syntax, definition) !== 0 || legacyParameterCount(syntax, definition) !== legacyArgumentCount(syntax, call)) return null;
        if (!builder.preparation.requireHeader(syntax, headers.inputs, only, call, reports) || !headers.resolved(syntax, only)) return null;
        signature = candidates.signature(syntax, headers, 0, only);
    }
    if (headers.types().parameterCount(signature) !== legacyArgumentCount(syntax, call)) return null;
    return headers.types().parameterType(signature, child - legacyFirstArgument(syntax, call));
}

function checkValue(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, headers: mut<Headers>,
    literals: PendingOperands | null, reports: mut<Reports>): ValueCall | null {
    const callee = syntax.child(call, 0);
    const signature = builder.actionType(callee);
    if (signature === null) return null;
    const kind = headers.types().kind(signature);
    if (!kind.same(kindCallable)) {
        reports.report(Finding.difference(issueCALL01, syntax.span(callee), null, "Callable", typeName(kind)));
        return null;
    }
    const count = headers.types().parameterCount(signature);
    const supplied = legacyArgumentCount(syntax, call);
    if (count !== supplied) {
        reports.report(Finding.difference(issueCALL02, syntax.span(call), syntax.span(callee), count, supplied));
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

function scalarOrCopy(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>, types: mut<Types>, operation: CoreDeclaration,
    literals: PendingOperands | null, reports: mut<Reports>): Action | null {
    const count = legacyArgumentCount(syntax, call);
    if (!reports.admitWork(chargeCandidate, 1, syntax.span(call))) return null;
    if (count !== 1) {
        reports.report(Finding.difference(issueCALL02, syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
        return null;
    }
    const node = syntax.child(call, 1);
    if (literals !== null && literals.hasLiteral(1)) {
        const literal = literals.literal(1);
        const input = operation.isScalar() ? types.primitive(new Kind(literal.conversionInput(scalarDomain(operation)))) : null;
        if (!literal.commit(syntax, builder, types, node, input, reports)) return null;
    }
    const argument = argumentType(builder, node);
    let parameters = new ParameterList();
    parameters.append(argument, readPassing);
    if (operation.isCopyOperation()) {
        if (!builder.preparation.trial() && !supportsCopy(types, argument, explicitCopy, reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.plain(issueCAP04,
                syntax.span(node), syntax.span(syntax.child(call, 0))));
            return null;
        }
        const binding = types.ownedBinding();
        return builder.output.ops.addCopyTarget(new CopyTarget(types.callable(parameters, argument, binding), operation));
    }
    const kind = types.kind(argument);
    const source = numeric(kind);
    if (source === null) {
        reports.report(Finding.difference(issueCALL03, syntax.span(node),
            syntax.span(syntax.child(call, 0)), "Numeric", typeName(kind)));
        return null;
    }
    const target = types.primitive(new Kind(scalarDomain(operation)));
    const binding = types.ownedBinding();
    const signature = types.callable(parameters, target, binding);
    return builder.output.ops.addConversionTarget(new ConversionTarget(signature, operation, conversionRule(source, scalarDomain(operation))));
}

function typeTest(syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
    operation: CoreDeclaration, literals: PendingOperands | null, reports: mut<Reports>): Action | null {
    if (!reports.admitWork(chargeCandidate, 1, syntax.span(call))) return null;
    const count = legacyArgumentCount(syntax, call);
    const callee = syntax.span(syntax.child(call, 0));
    if (count !== 1) {
        reports.report(Finding.difference(issueCALL02, syntax.span(call), callee, 1, count));
        return null;
    }
    const list = legacyTypeArguments(syntax, call);
    if (list === null || syntax.childCount(list) !== 1) {
        reports.report(Finding.difference(issueSIG03, list === null ? callee : syntax.span(list),
            callee, 1, list === null ? 0 : syntax.childCount(list)));
        return null;
    }
    const annotation = syntax.child(list, 0);
    const pattern = headers.typeAt(annotation);
    if (pattern === null) return null;
    if (headers.types().kind(pattern).same(kindVoid)) {
        reports.report(Finding.plain(issueSIG01, syntax.span(annotation), null));
        return null;
    }
    const node = legacyArgument(syntax, call, 0);
    const slot = legacyFirstArgument(syntax, call);
    if (literals !== null && literals.hasLiteral(slot)
        && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), node, null, reports)) return null;
    const subject = argumentType(builder, node);
    if (headers.types().kind(subject).same(kindVoid)) {
        reports.report(Finding.difference(issueCALL03, syntax.span(node), callee, "Value", "Void"));
        return null;
    }
    let parameters = new ParameterList();
    parameters.append(subject, readPassing);
    const result = headers.editTypes().primitive(kindBoolean);
    const cases = partition(headers.editTypes(), subject, pattern, reports, syntax.span(annotation));
    if (cases === null) return null;
    const binding = headers.types().ownedBinding();
    const target = new PatternTarget(headers.editTypes().callable(parameters, result, binding), operation, pattern);
    const patternTarget = builder.output.ops.addPatternTarget(target);
    commitCallee(syntax, call, builder, patternTarget);
    return builder.output.ops.addTypeTest(result, target, cases);
}

function checkOverload(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, call: NodeId,
    candidates: Candidates, acknowledgement: NodeId | null, literals: PendingOperands | null, alternatives: mut<Alternatives | null>,
    locals: mut<LocalFlow>, reports: mut<Reports>): Action | null {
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
    previewed: boolean, reports: mut<Reports>): Action | null {
    if (!commitSelection(syntax, call, builder, headers, candidates, literals, winner, previewed, reports)) return null;
    const declaration = candidates.at(builder.bindings, winner.position);
    const signature = winner.signature;
    const supplied = legacyTypeArguments(syntax, call);
    if (supplied !== null && winner.actuals !== null) {
        for (let slot: uint32 = 0; slot < syntax.childCount(supplied); slot += 1) {
            const term = syntax.child(supplied, slot);
            if (legacyStaticLiteral(syntax, term) || builder.inputSource(term) !== null) {
                const role = headers.types().bounds.binderDomain(declaration, slot) === null ? actTypeName : actStaticArgument;
                builder.decide(term, evaluation(role, headers.types().substitutionArgument(winner.actuals, slot)));
            }
        }
    }
    if (legacyKind(syntax, bindings.definition(declaration)).same(formExternalFunction)) {
        const definition = bindings.definition(declaration);
        const position = headers.external.lookup(definition);
        if (position === null) return null;
        const contract = syntax.external(position);
        if (!builder.preparation.trial() && contract.effects.unsafe !== (acknowledgement !== null)) {
            reports.report(Finding.plain(contract.effects.unsafe ? issueUNSAFE01 : issueUNSAFE02,
                syntax.span(call), syntax.span(bindings.nameNode(declaration))));
            return null;
        }
        const target = new NamedFunction(actExternalTarget, signature, declaration, winner.position, winner.actuals);
        const externalTarget = builder.output.ops.addNamedFunction(target);
        commitCallee(syntax, call, builder, externalTarget);
        return builder.output.ops.addExternalCall(headers.types().resultType(signature), target, acknowledgement);
    }
    if (legacyIsTemplate(syntax, declaration.position)) builder.demand(syntax, call);
    if (candidates.hasMethods()) {
        const method = candidates.method(winner.position);
        const target = winner.actuals === null ? method : new MethodSelection(actMethodTarget, signature, declaration,
            method.base, method.access, method.bound, winner.actuals);
        const name = syntax.child(legacyUngroup(syntax, syntax.child(call, 0)), 1);
        const methodName = builder.output.ops.addMethodSelection(new MethodSelection(actMethodName, signature, declaration, target.base, target.access, target.bound, winner.actuals));
        builder.decide(name, methodName);
        const methodTarget = builder.output.ops.addMethodSelection(target);
        commitCallee(syntax, call, builder, methodTarget);
        return builder.output.ops.addMethodCall(headers.types().resultType(signature), target);
    }
    const target = new NamedFunction(actFunctionTarget, signature, declaration, winner.position, winner.actuals);
    const functionTarget = builder.output.ops.addNamedFunction(target);
    commitCallee(syntax, call, builder, functionTarget);
    return builder.output.ops.addSourceCall(headers.types().resultType(signature), target);
}

export function checkCall(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId, builder: mut<BodyBuilder>, call: NodeId,
    named: Intrinsic | null, candidates: Candidates | null, acknowledgement: NodeId | null, literals: PendingOperands | null,
    expected: TypeId | null, checked: boolean, protectedOperation: boolean,
    alternatives: mut<Alternatives | null>, locals: mut<LocalFlow>, reports: mut<Reports>): Action | null {
    if (named !== null && named.isUnsafeOperation()) {
        let input = legacyArgument(syntax, call, 0);
        const arrow = legacyUngroup(syntax, input);
        const body = legacyUngroup(syntax, legacyArrowBody(syntax, arrow));
        const operation = builder.action(body);
        if (operation === null) return null;
        const token = operation.kind.same(actExternalCall) ? builder.output.ops.externalCall.get(operation).acknowledgement : null;
        if (token === null || token.position !== call.position) {
            reports.report(Finding.plain(issueUNSAFE02, syntax.span(body), syntax.span(call)));
            return null;
        }
        const result = operation.type;
        while (legacyKind(syntax, input).same(formGroupedExpression)) {
            builder.decide(input, evaluation(actGroup, result));
            input = syntax.child(input, 0);
        }
        builder.decide(arrow, evaluation(actAcknowledgement, result));
        const unsafeTarget = builder.output.ops.addUnsafeAction(actUnsafeTarget, result, named);
        commitCallee(syntax, call, builder, unsafeTarget);
        return builder.output.ops.addUnsafeAction(actUnsafe, result, named);
    }
    if (!argumentsReady(syntax, call, builder, literals)) return null;
    if (named !== null && named.isCollection()) {
        const factory = checkFactory(syntax, headers, builder, call, named, literals, reports);
        if (factory === null) return null;
        const member = legacyUngroup(syntax, syntax.child(call, 0));
        const qualifier = builder.output.ops.addCollectionHead(new CollectionHead(actFinQualifier, headers.editTypes().primitive(kindVoid), named));
        commitCallee(syntax, member, builder, qualifier);
        const factoryName = builder.output.ops.addCollectionHead(new CollectionHead(actFinFactoryName, factory.target.type, named));
        builder.decide(syntax.child(member, 1), factoryName);
        const factoryTarget = builder.output.ops.addCollectionHead(factory.target);
        commitCallee(syntax, call, builder, factoryTarget);
        return builder.output.ops.addFinFrom(move(factory));
    }
    if (named !== null && named.isPatternOperation()) return typeTest(syntax, headers, builder, call, named, literals, reports);
    if (candidates !== null) {
        return checkOverload(syntax, bindings, headers, builder, call, candidates, acknowledgement, literals, alternatives, locals, reports);
    }
    const explicit = legacyTypeArguments(syntax, call);
    if (explicit !== null) {
        const callee = syntax.span(syntax.child(call, 0));
        reports.report(Finding.difference(issueSIG03, syntax.span(explicit), callee, 0, syntax.childCount(explicit)));
        return null;
    }
    if (named === null) {
        const value = checkValue(syntax, call, builder, headers, literals, reports);
        if (value === null || !commitArguments(syntax, call, builder, headers, value.signature, literals, reports)) return null;
        const target = builder.action(legacyUngroup(syntax, syntax.child(call, 0)));
        if (target === null || !target.kind.same(actResourceTarget)) return builder.output.ops.addValueCall(move(value));
        const resource: ResourceTarget = builder.output.ops.resourceTarget.get(target);
        return builder.output.ops.addResourceCall(value.type, resource);
    }
    if (named.isOverflowScope() || named.isComptimeOperation() || named.isMoveOperation()) {
        const count = legacyArgumentCount(syntax, call);
        if (!reports.admitWork(chargeCandidate, 1, syntax.span(call))) return null;
        if (count !== 1) {
            reports.report(Finding.difference(issueCALL02, syntax.span(call), syntax.span(syntax.child(call, 0)), 1, count));
            return null;
        }
        const input = legacyArgument(syntax, call, 0);
        if (named.isMoveOperation()) {
            const slot = legacyFirstArgument(syntax, call);
            const trial = builder.preparation.trial();
            if (trial && literals !== null && literals.hasLiteral(slot)
                && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), input, null, reports)) return null;
            const operand = builder.action(legacyUngroup(syntax, input));
            if (operand !== null && operand.kind.same(actClosure)) {
                const target = new MoveTarget(operand.type, named);
                const closureTarget = builder.output.ops.addMoveTarget(target);
                commitCallee(syntax, call, builder, closureTarget);
                return builder.output.ops.addMoveClosure(target);
            }
            if (!trial) {
                const root = operand === null ? null : ownedRoot(syntax, bindings, headers, owner, builder, operand);
                if (operand !== null && operand.kind.same(actReceiver) && bindings.hasFinishDecorator(owner)) {
                    reports.report(Finding.plain(issueFINISH03, syntax.span(input), syntax.span(bindings.definition(owner))));
                    return null;
                }
                const fieldPlace = operand !== null && operand.kind.same(actFieldRead) ? builder.output.ops.field.get(operand).place : null;
                if (operand !== null && root !== null) {
                    const storage = operand.kind.same(actParameterRead) || operand.kind.same(actLocalRead) ? builder.output.ops.storageOf(operand) : operand.type;
                    if (!locals.writes.consumeRoot(root, storage, syntax.span(input), reports)) return null;
                } else if (operand !== null && operand.kind.same(actFieldRead) && fieldPlace !== null
                    && extractable(syntax, bindings, headers, owner, builder, input, reports)) {
                    const terminal = locals.resources !== null && locals.resources.terminal(fieldPlace);
                    if (!locals.writes.extract(fieldPlace, syntax.span(input), syntax.span(bindings.nameNode(builder.output.ops.field.get(operand).field)), reports, terminal)) return null;
                } else {
                    if (!reports.stopped()) reports.report(Finding.plain(issueMOVE01,
                        syntax.span(input), syntax.span(syntax.child(call, 0))));
                    return null;
                }
            }
            if (operand === null) return null;
            const target = new MoveTarget(operand.type, named);
            const moveTarget = builder.output.ops.addMoveTarget(target);
            commitCallee(syntax, call, builder, moveTarget);
            return builder.output.ops.addExplicitMove(target, locals.writes.live());
        }
        if (named.isComptimeOperation()) {
            const slot = legacyFirstArgument(syntax, call);
            if (literals !== null && literals.hasLiteral(slot)
                && !literals.literal(slot).commit(syntax, builder, headers.editTypes(), input, expected, reports)) return null;
            const target = new ComptimeTarget(named, argumentType(builder, input));
            const comptimeTarget = builder.output.ops.addComptimeTarget(target);
            commitCallee(syntax, call, builder, comptimeTarget);
            return builder.output.ops.addComptime(target);
        }
        if (!protectedOperation) {
            reports.report(Finding.plain(issueNUM03, syntax.span(call), null));
            return null;
        }
        const type = argumentType(builder, input);
        const overflowTarget = builder.output.ops.addOverflowAction(actOverflowTarget, named, type);
        commitCallee(syntax, call, builder, overflowTarget);
        return builder.output.ops.addOverflowAction(actCheckOverflow, named, type);
    }
    const target = scalarOrCopy(syntax, call, builder, headers.editTypes(), named, literals, reports);
    if (target === null) return null;
    commitCallee(syntax, call, builder, target);
    const result = headers.types().resultType(target.type);
    if (target.kind.same(actCopyTarget)) {
        const copy: CopyTarget = builder.output.ops.copyTarget.get(target);
        return builder.output.ops.addExplicitCopy(result, copy);
    }
    const conversion: ConversionTarget = builder.output.ops.conversionTarget.get(target);
    return builder.output.ops.addConversion(result, conversion, checked);
}

function commitCallee(syntax: Syntax, call: NodeId, builder: mut<BodyBuilder>,
    target: Action): void {
    const site = builder.groups(syntax, syntax.child(call, 0), target.type);
    builder.decide(site, target);
}
