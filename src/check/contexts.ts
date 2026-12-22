import { legacyAliasTarget, legacyArgument, legacyArrowBody, legacyArrowResult, legacyConstantValue,
    legacyConstraintHead, legacyDefinitionName, legacyFieldType, legacyImplementations, legacyIsTemplate,
    legacyKind, legacyLocalType, legacyNamePosition, legacyOperatorKey, legacyParameter,
    legacyParameterCount, legacyReceiver, legacyResult, legacyStaticLiteral, legacyTypeParameters,
    legacyUngroup, formArrow, formBindingName, formBlock, formClass, formCoalesce, formConditional,
    formConst, formConstructorTarget, formDecorator, formExternalFunction, formField, formGroupedExpression,
    formInterface, formLet, formMagnitude, formNegativeArgument, formRequirement, formSignatureInput,
    formTypeAlias, formTypeArguments, formTypeHead, formTypeName, formUninitializedLet } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeConformance, chargeRelation } from "../diagnostics/dimensions.js";
import { kindInterface, kindNominal, kindUnion, kindVariable } from "../model/type-kinds.js";
import { actAwait, actClosure, actCoalesce, actComptime, actConditional, actExternalCall, actGroup, actMethodCall,
    actSourceCall, actUnsafe, actValueCall, actYield } from "./action-kinds.js";
import { type HeaderUse, callableUse, modifierUse, headerAnnotation, headerArityLiteral, headerBlock, headerClass,
    headerConstraintApplication, headerConstructorBound, headerDecoratorName, headerDefiningName,
    headerExternalFunction, headerField, headerImplements, headerInterface, headerMagnitude, headerOperatorBase,
    headerOperatorKey, headerOriginTerm, headerParameter, headerParameterName, headerReceiverName,
    headerReceiverParameter, headerRequirement, headerSignatureInput, headerSignatureName, headerStaticArgument,
    headerStaticBound, headerTypeAlias, headerTypeArguments, headerTypeHead, headerTypeName, headerTypeParameter,
    headerTypeParameterName, headerTypeParameters } from "./header-uses.js";
import { type DeclarationList } from "../base/id-lists.js";
import { type NodeList } from "../syntax/node.js";
import { type ResultMode } from "../types/origins.js";
import { ownedPassing, readPassing } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import { InterfaceSupply } from "./interfaces.js";
import { Continuations } from "./continuations.js";
import { Retention } from "./retention.js";
import { Releases, type ReleaseSlot } from "./release-profile.js";
import type { Capture, CapturePlan } from "./environment.js";
import type { Bindings } from "../binding/scopes.js";
import type { InputSource } from "../binding/binding-rows.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Initialization } from "./initialization.js";
import { Replacements } from "./receiver.js";
import type { ConstantValue } from "../types/value.js";
import { FailureChecks } from "./failures.js";
import { editLast } from "../base/stack.js";
import { Preparation } from "./preparation.js";
import { type DeclarationId, type ScopeId, type TypeId, instanceKey, type InstanceId, type DeclarationDomain,
    type TypeDomain } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { move, Error, type borrow, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import { Substitutions } from "../types/substitution.js";
import type { Syntax } from "../syntax/tree.js";
import { Action } from "./action-columns.js";
import { evaluation } from "./call-actions.js";
import { CheckedScopes, ScopeTableId } from "./scope-exits.js";
import { type CheckedBody, currentInventory, Definition, type Bodies } from "./body-data.js";
import { BodyMark } from "./body-mark.js";

export class BodyBuilder {
    preparation: Preparation;
    failures: FailureChecks;
    retention: Retention;
    replacements: Replacements;
    continuations: Continuations;
    releases: Releases;
    private checking: boolean;
    private releaseRoots: DeclarationList | null;
    private payloads: NodeList;
    substitutions: Substitutions;
    roots: NodeList;
    moduleRequests: NodeList;
    private decided: Uint32Vector;
    private definitions: List<Definition | null>;
    output: mut<Bodies>;
    readonly bindings: borrow<Bindings, Bindings>;

    constructor(nodes: owned<uint32>, Bindings: Bindings, output: mut<Bodies>) {
        this.output = output;
        this.preparation = new Preparation();
        this.failures = new FailureChecks();
        this.retention = new Retention();
        this.replacements = new Replacements();
        this.continuations = new Continuations();
        this.releases = new Releases();
        this.checking = false;
        this.releaseRoots = null;
        this.substitutions = new Substitutions(null);
        this.definitions = createList<Definition | null>();
        this.bindings = Bindings;
        this.payloads = new IdList<Node>();
        this.roots = new IdList<Node>();
        this.moduleRequests = new IdList<Node>();
        this.decided = new Uint32Vector(nodes);
    }

    inputSource(site: NodeId): InputSource | null { return this.bindings.inputSource(site); }

    outsideDeclarations(this: mut<BodyBuilder>, limit: uint32): void {
        while (this.output.declarations.count() < limit) {
            this.output.declarations.append(0);
            this.output.sites.add(null, null);
        }
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: HeaderUse | null, declaration: DeclarationId,
        slot: uint32 | null): void {
        if (node.position !== this.output.declarations.count()) throw new Error("Use outside syntax order");
        this.output.declarations.append(declaration.position + 1);
        this.output.sites.add(role, slot);
    }

    private annotation(this: mut<BodyBuilder>, syntax: Syntax, start: NodeId, end: uint32,
        declaration: DeclarationId, slot: uint32 | null): void {
        for (let index = start.position; index < end; index += 1) {
            const type = new Id<Node>(index);
            const kind = legacyKind(syntax, type);
            if (this.bindings.originTerm(type)) this.associate(type, headerOriginTerm, declaration, slot);
            else if (legacyStaticLiteral(syntax, type) || this.bindings.staticInput(type) !== null) this.associate(type, headerStaticArgument, declaration, slot);
            else if (kind.same(formTypeName)) this.associate(type, headerTypeName, declaration, slot);
            else if (kind.same(formTypeHead)) this.associate(type, headerTypeHead, declaration, slot);
            else if (kind.same(formMagnitude)) this.associate(type, headerMagnitude, declaration, slot);
            else if (kind.same(formSignatureInput)) this.associate(type, headerSignatureInput, declaration, slot);
            else if (kind.same(formBindingName)) this.associate(type, headerSignatureName, declaration, slot);
            else this.associate(type, headerAnnotation, declaration, slot);
        }
    }

    private head(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        kind: HeaderUse | null): void {
        this.associate(definition, kind, declaration, null);
        const count = legacyNamePosition(syntax, definition);
        for (let index: uint32 = 0; index < count; index += 1) {
            const modifier = syntax.child(definition, index);
            const form = legacyKind(syntax, modifier);
            this.associate(modifier, modifierUse(form), declaration, null);
            if (form.same(formDecorator)) this.associate(syntax.child(modifier, 0), headerDecoratorName, declaration, null);
        }
        const key = legacyOperatorKey(syntax, definition);
        if (key !== null) {
            this.associate(key, headerOperatorKey, declaration, null);
            this.associate(syntax.child(key, 0), headerOperatorBase, declaration, null);
        }
        this.associate(legacyDefinitionName(syntax, definition), headerDefiningName, declaration, null);
        const list = legacyTypeParameters(syntax, definition);
        if (list !== null) {
            this.associate(list, headerTypeParameters, declaration, null);
            for (let position: uint32 = 0; position < syntax.childCount(list); position += 1) {
                const binder = syntax.child(list, position);
                this.associate(binder, headerTypeParameter, declaration, null);
                this.associate(syntax.child(binder, 0), headerTypeParameterName, declaration, null);
                for (let slot: uint32 = 1; slot < syntax.childCount(binder); slot += 1) {
                    const bound = syntax.child(binder, slot);
                    if (legacyKind(syntax, bound).same(formTypeHead)) {
                        this.associate(bound, headerTypeHead, declaration, null);
                        continue;
                    }
                    const first = syntax.child(bound, 1);
                    const role = this.bindings.coreType(syntax.child(bound, 0));
                    const constructor = role !== null && role.isConstructorBound();
                    this.associate(bound, constructor ? headerConstructorBound : role !== null && role.isComptimeOperation() ? headerStaticBound
                        : headerConstraintApplication, declaration, null);
                    this.associate(syntax.child(bound, 0), headerTypeHead, declaration, null);
                    if (constructor) this.associate(first, headerArityLiteral, declaration, null);
                    this.annotation(syntax, constructor ? new Id<Node>(first.position + 1) : first, syntax.subtreeEnd(bound), declaration, null);
                }
            }
        }
    }

    private signature(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, limit: uint32): void {
        const receiver = legacyReceiver(syntax, definition);
        if (receiver !== null) {
            this.associate(receiver, headerReceiverParameter, declaration, null);
            this.associate(syntax.child(receiver, 0), headerReceiverName, declaration, null);
            this.annotation(syntax, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), declaration, null);
        }
        for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, definition); slot += 1) {
            const parameter = legacyParameter(syntax, definition, slot);
            this.associate(parameter, headerParameter, declaration, slot);
            this.associate(syntax.child(parameter, 0), headerParameterName, declaration, slot);
            const end = slot + 1 === legacyParameterCount(syntax, definition) ? annotation === null ? limit : annotation.position : legacyParameter(syntax, definition, slot + 1).position;
            this.annotation(syntax, syntax.child(parameter, 1), end, declaration, slot);
        }
        if (annotation !== null) this.annotation(syntax, annotation, limit, declaration, null);
    }

    typeDeclaration(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (rowCount(this.definitions) !== declaration.position) throw new Error("Type outside declaration order");
        appendRow(this.definitions, valid ? new Definition(syntax, declaration, null, null) : null);
        const kind = legacyKind(syntax, definition);
        let role: HeaderUse;
        if (kind.same(formInterface)) role = headerInterface;
        else if (kind.same(formExternalFunction)) role = headerExternalFunction;
        else if (kind.same(formRequirement)) role = headerRequirement;
        else if (kind.same(formField)) role = headerField;
        else if (kind.same(formTypeAlias)) role = headerTypeAlias;
        else if (kind.same(formClass)) role = headerClass;
        else throw new Error("Expected type declaration");
        this.head(syntax, declaration, definition, role);
        const implementations = legacyImplementations(syntax, definition);
        if (implementations !== null) {
            this.associate(implementations, headerImplements, declaration, null);
            for (let index: uint32 = 0; index < syntax.childCount(implementations); index += 1) {
                const claim = syntax.child(implementations, index);
                const head = legacyConstraintHead(syntax, claim);
                if (head.position !== claim.position) this.associate(claim, headerConstraintApplication, declaration, null);
                this.annotation(syntax, head, syntax.subtreeEnd(claim), declaration, null);
            }
        }
        if (kind.same(formRequirement) || kind.same(formExternalFunction)) {
            this.signature(syntax, declaration, definition, legacyResult(syntax, definition), end);
        }
        if (kind.same(formField)) this.annotation(syntax, legacyFieldType(syntax, definition), end, declaration, null);
        if (kind.same(formTypeAlias)) this.annotation(syntax, legacyAliasTarget(syntax, definition), end, declaration, null);
    }

    constant(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32): void {
        if (rowCount(this.definitions) !== declaration.position) throw new Error("Constant outside declaration order");
        appendRow<Definition | null>(this.definitions, null);
        this.head(syntax, declaration, definition, null);
        const start = legacyConstantValue(syntax, definition).position;
        const annotation = legacyLocalType(syntax, definition);
        if (annotation !== null) this.annotation(syntax, annotation, start, declaration, null);
        this.expressions(syntax, declaration, start, end);
    }

    begin(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, block: NodeId, extent: uint32): void {
        if (rowCount(this.definitions) !== declaration.position) throw new Error("Body outside declaration order");
        const template = legacyIsTemplate(syntax, declaration.position);
        appendRow<Definition | null>(this.definitions, null);
        const form = legacyKind(syntax, definition);
        this.head(syntax, declaration, definition, callableUse(form, template));
        this.signature(syntax, declaration, definition, annotation, block.position);
        this.associate(block, headerBlock, declaration, null);
        this.expressions(syntax, declaration, block.position + 1, extent);
    }

    private expressions(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, start: uint32, extent: uint32): void {
        let position = start;
        while (position < extent) {
            const node = new Id<Node>(position);
            const form = legacyKind(syntax, node);
            this.associate(node, form.same(formBlock) ? headerBlock : form.same(formTypeArguments) ? headerTypeArguments : null, declaration, null);
            position += 1;
            if (form.same(formArrow)) {
                for (let slot: uint32 = 0; slot < legacyParameterCount(syntax, node); slot += 1) {
                    const parameter = legacyParameter(syntax, node, slot);
                    this.associate(parameter, null, declaration, null);
                    this.associate(syntax.child(parameter, 0), null, declaration, null);
                    const annotation = legacyLocalType(syntax, parameter);
                    if (annotation !== null) this.annotation(syntax, annotation, syntax.subtreeEnd(parameter), declaration, slot);
                }
                const result = legacyArrowResult(syntax, node);
                position = legacyArrowBody(syntax, node).position;
                if (result !== null) this.annotation(syntax, result, position, declaration, null);
            } else if (form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet)) {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                const annotation = legacyLocalType(syntax, node);
                if (annotation !== null) {
                    position = syntax.subtreeEnd(annotation);
                    this.annotation(syntax, annotation, position, declaration, null);
                }
            } else if (form.same(formTypeArguments)) {
                position = syntax.subtreeEnd(node);
                for (let index: uint32 = 0; index < syntax.childCount(node); index += 1) {
                    const argument = syntax.child(node, index);
                    if (legacyStaticLiteral(syntax, argument) || this.bindings.inputSource(argument) !== null) {
                        this.associate(argument, null, declaration, null);
                        if (legacyKind(syntax, argument).same(formNegativeArgument)) {
                            this.associate(syntax.child(argument, 0), headerMagnitude, declaration, null);
                        }
                    } else this.annotation(syntax, argument, syntax.subtreeEnd(argument), declaration, null);
                }
            } else if (form.same(formConstructorTarget)) {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                if (syntax.childCount(node) > 1) {
                    position = syntax.subtreeEnd(node);
                    this.annotation(syntax, syntax.child(node, 1), position, declaration, null);
                }
            }
        }
    }

    beginAttempt(this: mut<BodyBuilder>): BodyMark {
        this.output.ops.commit();
        this.decided.clear();
        return this.mark();
    }

    mark(): BodyMark {
        return new BodyMark(this.output.ops.mark(), this.decided.count(), this.roots.count(), this.payloads.count(), this.failures,
            this.retention.mark(), this.continuations.mark(), this.replacements.mark(), this.output.instances.interfaces.count(),
            this.moduleRequests.count());
    }

    since(mark: BodyMark): uint32 { return this.decided.count() - mark.sites; }

    rewind(this: mut<BodyBuilder>, mark: BodyMark): void {
        while (this.decided.count() > mark.sites) this.output.sites.discard(this.decided.pop());
        this.output.ops.rewind(mark.operations);
        this.output.instances.interfaces.rewind(mark.supplies);
        this.failures.rewind(mark.skips, mark.checks);
        this.retention.rewind(mark.retention);
        this.replacements.rewind(mark.replacements);
        this.continuations.rewind(mark.holdings);
        this.roots.truncate(mark.roots);
        this.moduleRequests.truncate(mark.moduleRequests);
        this.payloads.truncate(mark.payloads);
    }

    fit(this: mut<BodyBuilder>, syntax: Syntax, headers: mut<Headers>, node: NodeId, destination: TypeId, source: TypeId,
        access: ResultMode | null, reports: mut<Reports>): boolean {
        if (!this.fitSource(syntax, headers, node, destination, source, access, reports)) return false;
        if (access === null || this.preparation.trial()) return true;
        const kind = headers.types().kind(source);
        if (!kind.same(kindInterface) && !kind.same(kindUnion)) return true;
        const root = this.delivered(syntax, node);
        const form = legacyKind(syntax, root);
        if (!form.same(formConditional) && !form.same(formCoalesce)) return true;
        // Commit only after the enclosing use has selected its convention.
        let pending = new IdList<Node>();
        pending.append(root);
        while (pending.count() !== 0) {
            const choice = pending.pop();
            if (!reports.admitWork(chargeRelation, 2, syntax.span(choice))) return false;
            const action = this.action(choice);
            if (action === null || (!action.kind.same(actConditional) && !action.kind.same(actCoalesce))) throw new Error("Missing choice");
            const result = action.type;
            const present = action.kind.same(actCoalesce) ? this.output.ops.coalesce.get(action).present : null;
            const start = syntax.childCount(choice) - 2;
            for (let slot = start; slot < start + 2; slot += 1) {
                const operand = syntax.child(choice, slot);
                const value = this.actionType(operand);
                if (value === null) return false;
                const actual = slot === start && present !== null ? present : value;
                if (!this.fitSource(syntax, headers, operand, result, actual, access, reports)) return false;
                const child = this.delivered(syntax, operand);
                if (legacyKind(syntax, child).same(formConditional) || legacyKind(syntax, child).same(formCoalesce)) pending.append(child);
            }
        }
        return true;
    }

    private fitSource(this: mut<BodyBuilder>, syntax: Syntax, headers: mut<Headers>, node: NodeId, destination: TypeId, source: TypeId,
        access: ResultMode | null, reports: mut<Reports>): boolean {
        const site = syntax.span(node);
        if (accepts(headers.types(), destination, source, reports, site)) return true;
        const kind = headers.types().kind(source);
        if (reports.stopped() || (access !== null && access.mutable()) || (!kind.same(kindNominal) && !kind.same(kindVariable))) return false;
        const union = headers.types().kind(destination).same(kindUnion);
        if (!union && !headers.types().kind(destination).same(kindInterface)) return false;
        const owner = kind.same(kindNominal) ? headers.types().nominalOwner(source) : null;
        if (owner !== null && !this.preparation.requireHeader(syntax, headers.inputs, owner, node, reports)) return false;
        const receiver = owner === null ? source : headers.declaredType(syntax, owner);
        const count: uint32 = union ? headers.types().alternativeCount(destination) : 1;
        if (!reports.admitWork(chargeConformance, count, site)) return false;
        let head: NodeId | null = null;
        let selected: TypeId | null = null;
        for (let index: uint32 = 0; index < count; index += 1) {
            const arm = union ? headers.types().alternative(destination, index) : destination;
            if (!headers.types().kind(arm).same(kindInterface)) continue;
            const width = headers.types().argumentCount(arm);
            if (!reports.admitWork(chargeConformance, width, site)) return false;
            let argumentsList = new IdList<TypeDomain>();
            for (let slot: uint32 = 0; slot < width; slot += 1) argumentsList.append(headers.types().argument(arm, slot));
            const contract = headers.types().nominalOwner(arm);
            const claim = headers.directClaim(this.substitutions, receiver, source, contract, argumentsList, reports, site);
            if (reports.stopped()) return false;
            if (claim === null) continue;
            if (head !== null) return false;
            head = claim;
            selected = arm;
        }
        if (head === null || selected === null) return false;
        if (access !== null && !this.preparation.trial()) {
            this.output.instances.interfaces.record(new InterfaceSupply(node, source, selected, head, access.value() ? ownedPassing : readPassing));
        }
        return true;
    }

    templateSite(syntax: Syntax, node: NodeId): boolean {
        const owner = this.output.declarations.at(node.position);
        if (owner === 0) throw new Error("Demand outside declaration");
        return legacyIsTemplate(syntax, owner - 1);
    }

    demand(this: mut<BodyBuilder>, syntax: Syntax, node: NodeId): void {
        if (this.preparation.trial()) return;
        if (!this.templateSite(syntax, node)) this.roots.append(node);
    }

    groups(this: mut<BodyBuilder>, syntax: Syntax, node: NodeId, type: TypeId): NodeId {
        let current = node;
        while (legacyKind(syntax, current).same(formGroupedExpression)) {
            this.decide(current, evaluation(actGroup, type));
            current = syntax.child(current, 0);
        }
        return current;
    }

    decide(this: mut<BodyBuilder>, node: NodeId, action: owned<Action>): void {
        this.output.sites.decide(node, action);
        this.decided.append(node.position);
    }

    action(node: owned<NodeId>): Action | null { return this.output.sites.action(node); }
    decision(node: owned<NodeId>): Action { return this.output.sites.decision(node); }
    actionType(node: NodeId): TypeId | null { return this.output.sites.actionType(node); }

    recordExecution(this: mut<BodyBuilder>, syntax: Syntax, headers: Headers, owner: DeclarationId,
        writes: Initialization, node: NodeId, active: boolean, reports: mut<Reports>): boolean {
        if (!active) {
            this.failures.exclude(this.output.ops, syntax, headers, node, this.output.sites.decision(node));
            return true;
        }
        return !headers.protectsReceivers()
            || this.replacements.observe(this.output.ops, syntax, this.bindings, headers, owner, writes, node, this.output.sites.decision(node), reports);
    }

    resolveComptime(this: mut<BodyBuilder>, node: NodeId, instance: InstanceId | null, value: ConstantValue): void {
        let action = this.output.sites.decision(node);
        if (!action.kind.same(actComptime)) throw new Error("Missing compile-time operation");
        this.output.ops.comptime.edit(action).resolve(instanceKey(instance), value);
    }

    reachSuspension(this: mut<BodyBuilder>, node: NodeId): void {
        let operation = this.output.sites.decision(node);
        if (!operation.kind.same(actAwait) && !operation.kind.same(actYield)) throw new Error("Missing suspension");
        this.output.ops.suspension.edit(operation).reach();
    }

    settleIndex(this: mut<BodyBuilder>, node: NodeId, index: uint32): void {
        this.output.sites.settleIndex(this.output.ops, node, index);
    }

    delivered(syntax: Syntax, source: NodeId): NodeId {
        const site = legacyUngroup(syntax, source);
        const action = this.action(site);
        if (action === null || !action.kind.same(actUnsafe)) return site;
        const literal = legacyUngroup(syntax, legacyArgument(syntax, site, 0));
        return legacyUngroup(syntax, legacyArrowBody(syntax, literal));
    }

    copyInput(this: mut<BodyBuilder>, node: NodeId): void {
        this.output.sites.copyInput(this.output.ops, node);
    }

    copyResult(this: mut<BodyBuilder>, node: NodeId): void {
        let action = this.output.sites.decision(node);
        if (action.kind.same(actMethodCall)) this.output.ops.methodCall.edit(action).resultCopy = true;
        else if (action.kind.same(actSourceCall)) this.output.ops.sourceCall.edit(action).resultCopy = true;
        else if (action.kind.same(actExternalCall)) this.output.ops.externalCall.edit(action).resultCopy = true;
        else if (action.kind.same(actValueCall)) this.output.ops.valueCall.edit(action).resultCopy = true;
        else if (this.output.ops.slot.accepts(action.kind)) this.output.ops.slot.edit(action).resultCopy = true;
        else throw new Error("No delivery for borrowed result");
    }

    recordInvocation(this: mut<BodyBuilder>, node: NodeId, supplier: NodeId | null): void {
        let call = this.output.sites.decision(node);
        if (!call.kind.same(actValueCall)) throw new Error("Missing callable value invocation");
        if (supplier !== null) this.output.ops.valueCall.edit(call).requireExclusive(supplier);
    }

    capturePlan(arrow: owned<NodeId>): borrow<CapturePlan> {
        const closure = this.action(arrow);
        if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing closure");
        const plan: borrow<CapturePlan | null> = this.output.ops.closure.get(closure).captures;
        if (plan === null) throw new Error("Missing capture plan");
        return plan;
    }

    captureAt(arrow: NodeId, slot: uint32): Capture {
        return this.capturePlan(arrow).at(slot);
    }

    recordCaptures(this: mut<BodyBuilder>, arrow: NodeId, plan: owned<CapturePlan>): void {
        let closure = this.output.sites.decision(arrow);
        if (!closure.kind.same(actClosure) || this.output.ops.closure.get(closure).captures !== null) throw new Error("Unexpected capture plan");
        this.output.ops.closure.edit(closure).captures = move(plan);
    }

    takePayload(this: mut<BodyBuilder>, argument: NodeId): void {
        this.payloads.append(argument);
    }

    checkedBody(declaration: DeclarationId): CheckedBody | null {
        const definition = rowAt(this.definitions, declaration.position);
        return definition === null ? null : definition.body;
    }

    openScopes(this: mut<BodyBuilder>, declaration: DeclarationId, first: ScopeId | null): void {
        if (this.checking) throw new Error("Unfinished scope inventory");
        appendRow(this.output.inventories, new CheckedScopes(declaration, first));
        this.checking = true;
    }

    activeScopes(): borrow<CheckedScopes> {
        if (!this.checking) throw new Error("Missing scope inventory");
        return rowAt(this.output.inventories, rowCount(this.output.inventories) - 1);
    }

    editScopes(this: mut<BodyBuilder>): mut<CheckedScopes> {
        if (!this.checking) throw new Error("Missing scope inventory");
        return editLast(this.output.inventories);
    }

    takeScopes(this: mut<BodyBuilder>): CheckedScopes {
        if (!this.checking) throw new Error("Missing scope inventory");
        this.checking = false;
        return popRow(this.output.inventories);
    }

    checkedInventory(declaration: DeclarationId): ScopeTableId | null {
        const definition = rowAt(this.definitions, declaration.position);
        return definition === null ? null : definition.inventory;
    }

    scopes(id: owned<ScopeTableId>): borrow<CheckedScopes> {
        return id.current() ? this.activeScopes() : rowAt(this.output.inventories, id.index());
    }

    projectOrders(this: mut<BodyBuilder>, id: ScopeTableId, instance: InstanceId, syntax: Syntax, reports: mut<Reports>): boolean {
        return rowAt(this.output.inventories, id.index()).projectOrders(this.output.instances.edit(instance), syntax, reports);
    }

    private inventoryAt(site: NodeId): ScopeTableId | null {
        const owner = this.output.declarations.at(site.position);
        if (this.checking && !this.preparation.checkingArrow()
            && this.activeScopes().declaration.position + 1 === owner) return currentInventory;
        return owner === 0 ? null : this.checkedInventory(new Id<DeclarationDomain>(owner - 1));
    }

    releaseAt(site: NodeId, instance: InstanceId | null): ReleaseSlot | null {
        const id = this.inventoryAt(site);
        return id === null ? null : this.output.instances.release(instance, this.scopes(id).releaseAtSource(site));
    }

    hasReleases(body: NodeId, instance: InstanceId | null): boolean {
        const id = this.inventoryAt(body);
        const count: uint32 = id === null ? 0 : this.scopes(id).releaseCount();
        return instance === null ? count !== 0 : this.output.instances.request(instance).hasReleases(count);
    }

    cleanupSource(scope: NodeId, instance: InstanceId | null, position: uint32): NodeId | null {
        const id = this.inventoryAt(scope);
        if (id === null) return null;
        const scopes = this.scopes(id);
        const slot = scopes.exitPosition(this.bindings.scopeOf(scope));
        if (slot === null) return null;
        return scopes.rangeAt(slot).cleanupSource(this.output.instances, instance, position);
    }

    formalSlot(source: NodeId): uint32 | null {
        return this.output.sites.parameterAt(this.output.ops, source);
    }

    releaseRootCount(): uint32 {
        return this.releaseRoots === null ? 0 : this.releaseRoots.count();
    }

    releaseRoot(index: uint32): DeclarationId {
        if (this.releaseRoots === null) throw new Error("Missing release root");
        return this.releaseRoots.at(index);
    }

    needsBody(declaration: DeclarationId): boolean {
        return rowAt(this.definitions, declaration.position) === null;
    }

    complete(this: mut<BodyBuilder>, syntax: Syntax, scopes: owned<CheckedScopes>, body: CheckedBody | null): void {
        const declaration = scopes.declaration;
        if (rowAt(this.definitions, declaration.position) !== null) throw new Error("Already completed body");
        if (body !== null && body.declaration().position !== declaration.position) throw new Error("Crossed body inventory");
        if (scopes.releaseCount() > 0 && !legacyIsTemplate(syntax, declaration.position)) {
            if (this.releaseRoots === null) this.releaseRoots = new IdList<DeclarationDomain>();
            this.releaseRoots.append(declaration);
        }
        const inventory = new ScopeTableId(rowCount(this.output.inventories));
        appendRow(this.output.inventories, move(scopes));
        replaceRow<Definition | null>(this.definitions, declaration.position, new Definition(syntax, declaration, body, inventory));
    }

    finish(this: owned<BodyBuilder>, types: mut<Types>, reports: mut<Reports>): boolean {
        if (!reports.hasErrors()) this.output.sites.publish(this.output.ops, this.continuations);
        return this.output.publish(this.definitions, this.payloads, types, reports);
    }
}
