import { formArrow, formAssign, formAwait, formBlock, formCall, formCatch, formCatchParameter, formCoalesce,
    formConditional, formConst, formConstruct, formFinally, formFloatLiteral, formFor, formIf, formIndex,
    formIntegerLiteral, formLet, formLogicalAnd, formLogicalOr, formMember, formMethod, formNegativeArgument,
    formRequirement, formThis, formThrow, formTry, formTypeArguments, formUnaryMinus, formUnaryPlus,
    formUninitializedLet, formUsing, formValueName, formWhile, formYield } from "../syntax/forms.js";
import { headerBlock, headerMagnitude, headerParameter, headerTypeArguments } from "../check/header-uses.js";
import { NodeList } from "../model/id-lists.js";
import { inlineOperand } from "../check/external.js";
import type { Bindings } from "../binding/scopes.js";
import { updateOperator } from "../check/arithmetic.js";
import type { Bodies, CheckedBody } from "../check/contexts.js";
import type { CapturePlan } from "../check/environment.js";
import { resourceLock, type Action, type Comptime, type Conversion, type ExplicitCopy, type ExplicitMove, type ExternalCall, type FinFrom,
    type MethodCall, type MethodSelection, type MoveClosure, type ResourceCall, type SourceCall, type TypeTest } from "../check/operations.js";
import { type CoreDeclaration, type CoreId, unreachable } from "../model/core.js";
import { ContextId, type DeclarationId, NodeId, sameDeclarationId, sameTypeId, type TypeId } from "../model/ids.js";
import { Error, type borrow, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import { numericOperator } from "../syntax/events.js";
import type { Syntax } from "../syntax/tree.js";
import type { Environment } from "../types/formation.js";
import { checkAnnotation } from "./declarations.js";
import { checkExits } from "./exits.js";

function captures(bodies: Bodies, arrow: NodeId, occurrence: NodeId, root: NodeId): boolean {
    const closure = bodies.actionAt(arrow);
    if (closure === null || closure.kind !== "Closure" || closure.captures === null) return false;
    const slot = closure.captures.position(occurrence);
    return slot !== null && closure.captures.at(slot).root.index() === root.index();
}

function checkEnvironment(syntax: Syntax, bindings: Bindings, bodies: Bodies, arrow: NodeId): void {
    const closure = bodies.actionAt(arrow);
    if (closure === null || closure.kind !== "Closure") throw new Error("Missing closure");
    const uses = bindings.captureCount(arrow);
    const plan: borrow<CapturePlan | null> = closure.captures;
    if (plan === null) {
        if (uses !== 0) throw new Error("Missing environment");
        return;
    }
    let next: uint32 = 0;
    let writes = false;
    for (let index: uint32 = 0; index < uses; index += 1) {
        const use = bindings.capture(arrow, index);
        const slot = plan.position(use.occurrence);
        if (slot === null || slot > next || !captures(bodies, arrow, use.occurrence, use.root)
            || (use.through !== null && !captures(bodies, use.through, use.occurrence, use.root))) {
            throw new Error("Crossed closure use");
        }
        if (slot !== next) continue;
        next += 1;
        const capture = plan.at(slot);
        if (capture.site.index() <= arrow.index() || capture.site.index() >= syntax.subtreeEnd(arrow)) {
            throw new Error("Crossed capture site");
        }
        let root = capture.site;
        for (let depth: uint32 = 0; depth < capture.depth; depth += 1) {
            const action = bodies.actionAt(root);
            if (action === null || (action.kind !== "FieldRead" && action.kind !== "FieldCopy" && action.kind !== "FieldPlace"
                    && action.kind !== "PayloadRead" && action.kind !== "PayloadCopy"
                    && action.kind !== "PayloadPlace" && action.kind !== "IndexRead"
                    && action.kind !== "IndexCopy" && action.kind !== "IndexPlace")) {
                throw new Error("Invalid capture projection");
            }
            root = syntax.ungroup(syntax.child(root, 0));
        }
        if (plan.position(root) !== slot) throw new Error("Crossed capture root");
        writes = writes || capture.writes;
    }
    if (next !== plan.count() || writes !== plan.writes) throw new Error("Invalid environment");
}

function checkArrow(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    context: ContextId, site: NodeId, signature: TypeId): void {
    const types = headers.types();
    if (types.kind(signature) !== "Callable" || types.parameterCount(signature) !== syntax.parameterCount(site)) {
        throw new Error("Missing arrow signature");
    }
    for (let slot: uint32 = 0; slot < syntax.parameterCount(site); slot += 1) {
        const parameter = syntax.parameter(site, slot);
        const name = syntax.child(parameter, 0);
        const binding = bodies.actionIn(parameter, context);
        const named = bodies.actionIn(name, context);
        const type = types.parameterType(signature, slot);
        const access = types.parameterAccess(signature, slot);
        if (binding === null || binding.kind !== "ArrowParameter" || named === null || named.kind !== "ArrowParameterName"
            || binding.local.index() !== parameter.index() || named.local.index() !== parameter.index()
            || binding.parameter !== slot || named.parameter !== slot || !binding.access.same(access) || !named.access.same(access)
            || binding.type.index() !== type.index() || named.type.index() !== type.index()) {
            throw new Error("Crossed arrow input");
        }
        const annotation = syntax.localType(parameter);
        if (annotation !== null) {
            if (!headers.parameterAccess(syntax, parameter).same(access)) throw new Error("Wrong arrow access");
            checkAnnotation(bindings, headers, bodies, annotation, syntax.subtreeEnd(annotation), context, slot, type);
        }
    }
    const result = syntax.arrowResult(site);
    if (result !== null) checkAnnotation(bindings, headers, bodies, result, syntax.subtreeEnd(result), context, null, types.resultType(signature));
}

function sameCore(actual: CoreDeclaration | null, expected: CoreId): boolean {
    return actual !== null && actual.id.same(expected);
}

function sameArguments(left: Environment | null, right: Environment | null): boolean {
    return left === null ? right === null : right !== null && left.scope === right.scope;
}

function sameMethod(left: MethodSelection, right: MethodSelection): boolean {
    return left.type.index() === right.type.index() && left.declaration.index() === right.declaration.index()
        && left.base.index() === right.base.index()
        && (left.access === null ? right.access === null : right.access !== null && left.access.same(right.access))
        && (left.bound === null ? right.bound === null : right.bound !== null && left.bound.index() === right.bound.index())
        && sameArguments(left.actuals, right.actuals);
}

function sameCallee(actual: Action | null, call: MethodCall | SourceCall | ExternalCall | ResourceCall | TypeTest
    | ExplicitCopy | Conversion | FinFrom | ExplicitMove | MoveClosure | Comptime): boolean {
    if (actual === null || actual.type.index() !== call.target.type.index()) return false;
    if (call.kind === "MethodCall") return actual.kind === "MethodTarget" && sameMethod(actual, call.target);
    if (call.kind === "SourceCall" || call.kind === "ExternalCall") {
        return (actual.kind === "FunctionTarget" || actual.kind === "ExternalTarget") && actual.kind === call.target.kind
            && actual.declaration.index() === call.target.declaration.index() && actual.slot === call.target.slot
            && sameArguments(actual.actuals, call.target.actuals);
    }
    if (call.kind === "ResourceCall") return actual.kind === "ResourceTarget" && actual.operation.same(call.target.operation)
        && actual.base.index() === call.target.base.index();
    if (call.kind === "TypeTest") return actual.kind === "PatternTarget" && actual.operation.same(call.target.operation)
        && actual.pattern.index() === call.target.pattern.index();
    if (call.kind === "ExplicitCopy") return actual.kind === "CopyTarget" && actual.operation.same(call.target.operation);
    if (call.kind === "Convert") return actual.kind === "ConversionTarget" && actual.scalar.same(call.target.scalar) && actual.domain === call.target.domain
        && actual.rule === call.target.rule;
    if (call.kind === "FinFrom") return actual.kind === "FinFactory" && actual.collection.same(call.target.collection);
    if (call.kind === "ExplicitMove" || call.kind === "MoveClosure") {
        return actual.kind === "MoveTarget" && actual.operation.same(call.target.operation);
    }
    if (call.kind === "Comptime") return actual.kind === "ComptimeTarget" && actual.operation.same(call.target.operation);
    return unreachable(call);
}

function selectedArguments(syntax: Syntax, bindings: Bindings, declaration: DeclarationId, actuals: Environment | null): boolean {
    const arity = syntax.typeParameterCount(bindings.definition(declaration));
    if (actuals === null) return arity === 0;
    return actuals.owner.index() === declaration.index() && actuals.self === null && actuals.count === arity;
}

function checkSourceEndpoint(syntax: Syntax, headers: Headers, bodies: Bodies, context: ContextId, site: NodeId,
    declaration: DeclarationId, signature: TypeId, receiver: TypeId | null, inputs: Environment | null): void {
    const types = headers.types();
    const generic = syntax.isTemplate(declaration.index());
    const width: uint32 = generic ? bodies.width(context) : 1;
    for (let slot: uint32 = 0; slot < width; slot += 1) {
        const caller = bodies.context(new ContextId(context.index() + slot));
        const selected = bodies.selectedEntry(site, caller, declaration);
        const source = caller.specialization;
        if (generic && source === null && syntax.isTemplate(caller.declaration.index())) {
            if (selected !== null) throw new Error("Executable entry in symbolic call");
            continue;
        }
        if (selected === null) throw new Error("Missing executable entry");
        const entry = bodies.entry(selected);
        const expected = bodies.projectType(types, source, signature);
        if (entry.declaration().index() !== declaration.index() || entry.callableType().index() !== expected.index()) {
            throw new Error("Crossed executable");
        }
        if (!generic) continue;
        const target = bodies.context(bodies.contextOf(selected)).specialization;
        if (target === null) throw new Error("Missing executable specialization");
        const instance = bodies.instance(target);
        const actual = receiver === null ? null : bodies.projectType(types, source, receiver);
        if (!sameTypeId(instance.receiver, actual)) throw new Error("Crossed executable receiver");
        const arity: uint32 = inputs === null ? 0 : inputs.count;
        if (instance.argumentCount() !== arity) throw new Error("Wrong executable arity");
        if (inputs === null) continue;
        for (let index: uint32 = 0; index < inputs.count; index += 1) {
            const term = types.substitutionArgument(inputs, index);
            const argument = bodies.projectType(types, source, term);
            if (argument.index() !== instance.argument(types, index).index()) throw new Error("Crossed executable argument");
        }
    }
}

function checkMovedOwner(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies, declaration: DeclarationId,
    body: CheckedBody | null, leaf: NodeId, type: TypeId): void {
    let node = leaf;
    while (true) {
        const selection = bodies.actionAt(node);
        const projected = node.index() !== leaf.index();
        if (!projected && (selection === null || selection.type.index() !== type.index())) throw new Error("Wrong move operand");
        if (selection === null) throw new Error("Missing move owner");
        if (selection.kind === "FieldRead") {
            if (selection.place === null || (projected && selection.type.index() !== selection.storage.index())
                || syntax.readonlyField(bindings.definition(selection.field))) throw new Error("Invalid field move");
            node = syntax.ungroup(syntax.child(node, 0));
            continue;
        }
        if (selection.kind === "Receiver") {
            if (!syntax.kind(bindings.definition(declaration)).same(formMethod) || !headers.receiverAccess(syntax, declaration).owned()) {
                throw new Error("Borrowed receiver move");
            }
            return;
        }
        if (selection.kind !== "LocalRead" && selection.kind !== "ParameterRead") throw new Error("Missing move owner");
        if (selection.kind === "ParameterRead" && (body === null
            || !headers.types().parameterAccess(body.callableType(), selection.parameter).owned())) {
            throw new Error("Borrowed parameter move");
        }
        if (selection.kind === "LocalRead") {
            const binding = bodies.actionAt(selection.local);
            if (binding !== null && binding.kind === "ArrowParameter" && !binding.access.owned()) throw new Error("Borrowed arrow input move");
        }
        if (projected && (selection.type.index() !== selection.storage.index()
            || (selection.kind === "LocalRead" && syntax.kind(selection.local).same(formConst)))) throw new Error("Invalid field owner");
        return;
    }
}

export function checkOperations(syntax: Syntax, bindings: Bindings, headers: Headers, bodies: Bodies,
    declaration: DeclarationId, context: ContextId, start: uint32, end: uint32): uint32 {
    const parent = bindings.parent(declaration);
    const template = syntax.isTemplate(declaration.index());
    const unit = bodies.context(context);
    const body = unit.body;
    const inventory = unit.inventory;
    let arrows: NodeList | null = null;
    let moving: NodeId | null = null;
    let nested: uint32 = 0;
    let ordinal: uint32 = body === null ? 0 : 1;
    for (let index = start; index < end; index += 1) {
        const site = new NodeId(index);
        while (arrows !== null && arrows.count() !== 0 && syntax.subtreeEnd(arrows.at(arrows.count() - 1)) <= index) arrows.pop();
        const arrow = arrows === null || arrows.count() === 0 ? null : arrows.at(arrows.count() - 1);
        if (syntax.kind(site).same(formBlock) || syntax.kind(site).same(formFor)) {
            if (inventory === null || bindings.scopeOf(site).index() !== bodies.scopes(inventory).first().index() + ordinal) {
                throw new Error("Wrong lexical scope");
            }
            ordinal += 1;
        }
        if (syntax.kind(site).same(formBlock)) {
            if (!bodies.hasHeader(site, context, headerBlock)) throw new Error("Missing nested block");
            continue;
        }
        if (syntax.kind(site).same(formTypeArguments)) {
            if (!bodies.hasHeader(site, context, headerTypeArguments)) throw new Error("Missing call type arguments");
            const last = syntax.subtreeEnd(site);
            for (let slot: uint32 = 0; slot < syntax.childCount(site); slot += 1) {
                const root = syntax.child(site, slot);
                const source = bindings.inputSource(root);
                const argument = bodies.actionIn(root, context);
                if (source !== null && argument !== null && argument.kind === "StaticArgument") {
                    const origin = source.constant !== null ? bindings.definition(source.constant)
                        : source.local !== null && syntax.kind(source.local).same(formConst) ? source.local : null;
                    const domain = headers.types().staticDomain(argument.type);
                    if (origin === null || domain === null || !sameTypeId(domain, bodies.actionTypeAt(origin))) {
                        throw new Error("Wrong static input");
                    }
                    continue;
                }
                if (syntax.staticLiteral(root)) {
                    if (argument === null || argument.kind !== "StaticArgument" || headers.types().kind(argument.type) !== "StaticValue"
                        || (syntax.kind(root).same(formNegativeArgument) && !bodies.hasHeader(syntax.child(root, 0), context, headerMagnitude))) {
                        throw new Error("Missing static argument");
                    }
                    continue;
                }
                const type = headers.typeAt(root);
                if (type === null) throw new Error("Missing call annotation");
                if (source !== null && (argument === null || argument.kind !== "TypeName" || argument.type.index() !== type.index())) {
                    throw new Error("Wrong explicit type input");
                }
                checkAnnotation(bindings, headers, bodies, root, syntax.subtreeEnd(root), context, null, type);
            }
            index = last - 1;
            continue;
        }
        const operation = bodies.actionIn(site, context);
        if (operation === null) throw new Error("Missing body action");
        const supply = bodies.interfaces().supply(site);
        if (supply !== null) {
            const types = headers.types();
            const claim = headers.contracts.atHead(supply.head);
            const sourceType = operation.kind === "OperatorUpdate" ? types.resultType(operation.signature) : operation.type;
            if (types.kind(supply.destination) !== "Interface" || supply.access.mutable()
                || claim.environment.owner.index() !== types.nominalOwner(supply.destination).index()
                || (supply.source.index() !== sourceType.index() && types.kind(sourceType) !== "Union")) {
                throw new Error("Invalid interface delivery");
            }
            const width = bodies.width(context);
            for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
                const specialization = bodies.context(new ContextId(context.index() + slot)).specialization;
                const id = bodies.interfaces().witness(specialization, site);
                const source = bodies.projectType(types, specialization, supply.source);
                const destination = bodies.projectType(types, specialization, supply.destination);
                if (source.index() === destination.index()) {
                    if (id !== null) throw new Error("Unexpected identity witness");
                    continue;
                }
                if (id === null) throw new Error("Missing delivery witness");
                const witness = bodies.interfaces().table(id);
                if (witness.source.index() !== source.index() || witness.destination.index() !== destination.index()) {
                    throw new Error("Unclosed delivery");
                }
            }
        }
        const form = syntax.kind(site);
        if (operation.kind === "Acknowledgement") {
            if (!form.same(formArrow) || syntax.parameterCount(site) !== 0 || syntax.arrowResult(site) !== null
                || !sameTypeId(bodies.actionTypeAt(syntax.arrowBody(site)), operation.type)) throw new Error("Invalid acknowledgement");
            continue;
        }
        if (operation.kind === "UnsafeTarget" && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.operation)) {
            throw new Error("Crossed unsafe target");
        }
        if (operation.kind === "Unsafe") {
            const input = inlineOperand(syntax, site);
            const target = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            const selected = input === null ? null : bodies.actionAt(syntax.ungroup(input));
            if (target === null || target.kind !== "UnsafeTarget" || !target.operation.same(operation.operation)) {
                throw new Error("Invalid unsafe operation");
            }
            const acknowledgement = bodies.actionAt(syntax.ungroup(syntax.argument(site, 0)));
            if (acknowledgement === null || acknowledgement.kind !== "Acknowledgement"
                || selected === null || selected.kind !== "ExternalCall" || selected.type.index() !== operation.type.index()
                || (selected.acknowledgement === null || selected.acknowledgement.index() !== site.index())) throw new Error("Invalid unsafe operation");
        }
        if (form.same(formArrow) || operation.kind === "Closure") {
            if (!form.same(formArrow) || operation.kind !== "Closure") throw new Error("Missing arrow action");
            if (operation.moving !== (moving !== null && moving.index() === site.index())) throw new Error("Wrong arrow movement");
            moving = null;
            checkArrow(syntax, bindings, headers, bodies, context, site, operation.type);
            checkEnvironment(syntax, bindings, bodies, site);
            const root = syntax.arrowBody(site);
            if (syntax.kind(root).same(formBlock)) {
                if (inventory === null) throw new Error("Missing arrow scope");
                const scopes = bodies.scopes(inventory);
                const scope = bindings.scopeOf(root);
                const exits = scopes.exits(scope);
                if (exits.block.index() !== root.index()) throw new Error("Missing arrow exits");
                nested += checkExits(syntax, bindings, bodies, scopes, scope);
            }
            if (arrows === null) arrows = new NodeList();
            arrows.append(site);
            index = root.index() - 1;
            continue;
        }
        if ((form.same(formIntegerLiteral) || form.same(formFloatLiteral)) !== (operation.kind === "Numeric")) {
            throw new Error("Numeric payload outside its source literal");
        }
        if (form.same(formIf) || form.same(formFor) || form.same(formWhile)) {
            const condition = form.same(formIf) ? syntax.child(site, 0) : syntax.loopTest(site);
            const test = condition === null ? null : bodies.actionAt(condition);
            const type = test === null ? null : headers.types().kind(test.type);
            if (operation.kind !== "Branch") throw new Error("Missing branch");
            if (condition === null) {
                if (!operation.outcome.first || operation.outcome.second) throw new Error("Conditional exit without a test");
            } else if (type === "Never" ? !operation.outcome.neither() : type !== "Boolean") {
                throw new Error("Invalid discriminator");
            }
        }
        if ((form.same(formConditional) && operation.kind !== "Conditional") || (form.same(formCoalesce) && operation.kind !== "Coalesce")
            || (form.same(formLogicalAnd) && operation.kind !== "AndThen") || (form.same(formLogicalOr) && operation.kind !== "OrElse")) {
            throw new Error("Crossed expression choice");
        }
        if (form.same(formTry) || form.same(formCatch) || form.same(formFinally)) {
            const region = form.same(formTry) ? "Try" : form.same(formCatch) ? "Catch" : "Finally";
            if (operation.kind !== region || headers.types().kind(operation.type) !== "Void") throw new Error("Crossed exception region");
            continue;
        }
        if (form.same(formThrow)) {
            const child = bodies.actionAt(syntax.child(site, 0));
            const kind = child === null ? null : headers.types().kind(child.type);
            if (operation.kind !== "Throw" || headers.types().kind(operation.type) !== "Never"
                || (kind !== "Error" && kind !== "Never")) throw new Error("Invalid throw operand");
            continue;
        }
        if (form.same(formCatchParameter)) {
            const name = bodies.actionAt(syntax.child(site, 0));
            if (operation.kind !== "CatchParameter" || name === null || name.kind !== "LocalName" || name.local.index() !== index
                || name.type.index() !== operation.type.index() || operation.local.index() !== index
                || !operation.access.value() || !name.access.value() || headers.types().kind(operation.type) !== "Error") {
                throw new Error("Crossed caught error");
            }
            continue;
        }
        if (form.same(formLet) || form.same(formConst) || form.same(formUsing) || form.same(formUninitializedLet)) {
            const name = syntax.child(site, 0);
            const binding = bodies.actionAt(name);
            if (operation.kind !== (form.same(formUninitializedLet) ? "DeclareLocal" : "BindLocal")
                || operation.local.index() !== index || binding === null || binding.kind !== "LocalName" || binding.local.index() !== index
                || !binding.access.same(operation.access) || (form.same(formUninitializedLet) && !operation.access.value())
                || binding.type.index() !== operation.type.index() || headers.types().kind(operation.type) === "Void") {
                throw new Error("Missing local declaration");
            }
            if (form.same(formUsing)) {
                const lock = bodies.actionAt(syntax.ungroup(syntax.child(site, 1)));
                if (lock === null || lock.kind !== "ResourceCall" || !lock.target.operation.same(resourceLock)
                    || headers.types().kind(operation.type) !== "Guard") throw new Error("Invalid guard source");
            }
            const annotation = syntax.localType(site);
            if (annotation !== null) {
                const after = syntax.subtreeEnd(annotation);
                checkAnnotation(bindings, headers, bodies, annotation, after, context, null, operation.type);
                index = after - 1;
            }
            continue;
        }
        if (operation.kind === "StaticRead") {
            const value = bindings.expressionValue(declaration, site);
            const binder = value === null ? null : value.binder();
            if (binder === null || !sameTypeId(headers.typeAt(binder), operation.variable)
                || !sameTypeId(headers.types().staticDomain(operation.variable), operation.type)) {
                throw new Error("Crossed static parameter");
            }
        }
        if (operation.kind === "ConstantRead") {
            const binding = bindings.expressionValue(declaration, site);
            const constant = binding === null ? null : binding.constant();
            if (!form.same(formValueName) || constant === null || constant.index() !== operation.declaration.index()
                || bindings.definition(constant).index() !== operation.definition.index()
                || headers.declaredType(syntax, constant).index() !== operation.type.index()) {
                throw new Error("Crossed constant reference");
            }
        }
        if (operation.kind === "LocalRead" || operation.kind === "LocalCopy" || operation.kind === "LocalPlace") {
            const binding = bindings.expressionValue(declaration, site);
            const local = bodies.actionAt(operation.local);
            const origin = binding === null ? null : binding.local();
            if (!form.same(formValueName) || origin === null
                || origin.index() !== operation.local.index() || operation.local.index() >= index
                || (local === null || local.type.index() !== operation.storage.index())
                || (arrow !== null && operation.local.index() < arrow.index() && !captures(bodies, arrow, site, operation.local))
                || (operation.kind === "LocalPlace" && operation.access.read())
                || (operation.kind === "LocalPlace" && local.kind === "ArrowParameter" && local.access.read())
                || (operation.kind === "LocalPlace" && syntax.kind(operation.local).same(formConst))) {
                throw new Error("Crossed local use");
            }
        }
        if (form.same(formMember)) {
            const base = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            const selector = syntax.child(site, 1);
            const member = bodies.actionAt(selector);
            if (operation.kind === "ResourceTarget") {
                if (base === null || operation.base.index() !== syntax.child(site, 0).index()
                    || member === null || member.kind !== "OperationName" || member.type.index() !== operation.type.index()) throw new Error("Crossed resource operation");
            } else if (operation.kind === "PayloadRead" || operation.kind === "PayloadCopy" || operation.kind === "PayloadPlace") {
                const types = headers.types();
                if (base === null || member === null || member.kind !== "PayloadName" || member.type.index() !== operation.storage.index()
                    || types.kind(base.type) !== (operation.guard === null ? "Shared" : "Guard")
                    || types.argument(base.type, 0).index() !== operation.storage.index()
                    || (operation.guard === null && operation.kind === "PayloadPlace")
                    || (operation.guard !== null && (base.kind !== "LocalRead" || operation.guard.index() !== base.local.index()))) {
                    throw new Error("Crossed protected storage");
                }
            } else if (operation.kind === "FinFactory") {
                if (base === null || base.kind !== "FinQualifier" || member === null || member.kind !== "FinFactoryName"
                    || !base.collection.same(operation.collection) || !member.collection.same(operation.collection)
                    || member.type.index() !== operation.type.index()) throw new Error("Crossed Fin factory selection");
            } else if (operation.kind === "MethodTarget") {
                const bound = operation.bound;
                const contract = bound === null ? null : bindings.sourceType(bound);
                const owner = base !== null && base.kind === "ClassQualifier" ? base.declaration : contract !== null ? contract.owner
                    : base !== null && (headers.types().kind(base.type) === "Nominal" || headers.types().kind(base.type) === "Interface") ? headers.types().nominalOwner(base.type) : null;
                if (base === null || member === null || member.kind !== "MethodName" || owner === null
                    || !sameMethod(member, operation)
                    || (bound !== null && (contract === null || headers.types().kind(base.type) !== "Variable"
                        || headers.contracts.atHead(bound).receiver.index() !== base.type.index()
                        || (operation.actuals === null && !sameTypeId(headers.requirementType(bound, operation.declaration), operation.type))))
                    || !selectedArguments(syntax, bindings, operation.declaration, operation.actuals)
                    || operation.base.index() !== syntax.child(site, 0).index()
                    || (base.kind === "ClassQualifier") !== (operation.access === null)
                    || (operation.access !== null && !headers.receiverAccess(syntax, operation.declaration).same(operation.access))
                    || !sameDeclarationId(operation.access === null ? bindings.staticMember(owner, selector)
                        : bindings.instanceMember(owner, selector), operation.declaration)) {
                    throw new Error("Crossed method selection");
                }
            } else if (base === null || member === null || member.kind !== "FieldName" || (operation.kind !== "FieldRead"
                && operation.kind !== "FieldCopy" && operation.kind !== "FieldPlace")
                || member.field.index() !== operation.field.index() || member.type.index() !== operation.storage.index()
                || (operation.place !== null && operation.place.storage.index() !== member.type.index())
                || !sameDeclarationId(bindings.instanceMember(headers.types().nominalOwner(base.type), selector), operation.field)) {
                throw new Error("Crossed field selection");
            }
        }
        if (operation.kind === "MethodCall" && syntax.kind(bindings.definition(operation.target.declaration)).same(formRequirement)) {
            const types = headers.types();
            const method = operation.target;
            const base = bodies.actionAt(method.base);
            if (base === null) throw new Error("Missing requirement receiver");
            const width = bodies.width(context);
            for (let slot: uint32 = template ? 1 : 0; slot < width; slot += 1) {
                const owner = bodies.context(new ContextId(context.index() + slot));
                const receiver = bodies.projectType(types, owner.specialization, base.type);
                const signature = bodies.projectType(types, owner.specialization, method.type);
                const entry = bodies.selectedEntry(site, owner, method.declaration);
                if (types.kind(receiver) === "Interface") {
                    if (entry !== null || types.open(receiver) || types.open(signature)
                        || !sameDeclarationId(bindings.parent(method.declaration), types.nominalOwner(receiver))) {
                        throw new Error("Invalid interface endpoint");
                    }
                } else if (method.bound === null || entry === null || bodies.entry(entry).callableType().index() !== signature.index()
                    || !sameDeclarationId(bindings.parent(bodies.entry(entry).declaration()), types.nominalOwner(receiver))) {
                    throw new Error("Unclosed requirement");
                }
            }
        } else if (operation.kind === "SourceCall" || operation.kind === "MethodCall") {
            const target = operation.target;
            const receiver = operation.kind === "MethodCall" && operation.target.access !== null
                ? bodies.actionTypeAt(operation.target.base) : null;
            checkSourceEndpoint(syntax, headers, bodies, context, site, target.declaration, target.type, receiver, target.actuals);
        } else if (operation.kind === "OperatorCall" || operation.kind === "OperatorUpdate") {
            checkSourceEndpoint(syntax, headers, bodies, context, site, operation.declaration, operation.signature, null, operation.actuals);
        } else if (operation.kind === "Construct" && operation.initializer !== null) {
            checkSourceEndpoint(syntax, headers, bodies, context, site, operation.initializer.declaration,
                operation.initializer.signature, operation.type, null);
        }
        if (operation.kind === "OperatorCall" || operation.kind === "OperatorUpdate") {
            const group = bindings.operatorMethod(operation.declaration);
            const update = operation.kind === "OperatorUpdate";
            const types = headers.types();
            const left = bodies.actionAt(syntax.child(site, 0));
            const right = bodies.actionAt(syntax.child(site, 1));
            const expected = update ? updateOperator(form) : numericOperator(form);
            if (group === null || expected === null || !operation.operator.same(group.slot.operation)
                || !operation.operator.same(expected)
                || !selectedArguments(syntax, bindings, operation.declaration, operation.actuals)
                || (operation.actuals === null && headers.callableType(syntax, operation.declaration).index() !== operation.signature.index())
                || types.parameterCount(operation.signature) !== 2 || left === null || right === null
                || !((types.kind(left.type) === "Nominal" && bindings.hasOperator(types.nominalOwner(left.type), group))
                    || (types.kind(right.type) === "Nominal" && bindings.hasOperator(types.nominalOwner(right.type), group)))
                || (!update && types.resultType(operation.signature).index() !== operation.type.index())) {
                throw new Error("Crossed operator selection");
            }
        }
        if (form.same(formIndex)) {
            const base = bodies.actionAt(syntax.child(site, 0));
            const index = bodies.actionAt(syntax.child(site, 1));
            const types = headers.types();
            if (base === null || index === null || types.kind(base.type) !== "FixedArray"
                || (operation.kind !== "IndexPlace" && operation.kind !== "IndexCopy" && operation.kind !== "IndexRead")
                || operation.storage.index() !== types.argument(base.type, 0).index()) throw new Error("Crossed element storage");
            if (operation.bounded) {
                if (types.kind(index.type) !== "Fin" || types.extent(index.type).index() !== types.extent(base.type).index()) {
                    throw new Error("Crossed bounded index");
                }
            } else if (types.kind(index.type) !== "UInt32" && types.kind(index.type) !== "Never") throw new Error("Invalid array index");
        }
        if (operation.kind === "Compound" || operation.kind === "OperatorUpdate") {
            const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            if ((place === null || (place.kind !== "PayloadPlace" && place.kind !== "IndexPlace" && place.kind !== "FieldPlace"
                     && place.kind !== "LocalPlace" && place.kind !== "ParameterPlace"))
                || (operation.kind === "Compound" && headers.types().kind(place.type) !== operation.domain)
                || headers.types().kind(operation.type) !== "Void") throw new Error("Invalid compound assignment");
        }
        if (form.same(formAssign)) {
            const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
            if (place !== null && place.kind === "ParameterPlace") {
                if ((operation.kind !== "ReplaceParameter" && operation.kind !== "InitializeParameter" && operation.kind !== "ConditionalParameterWrite")
                    || operation.parameter !== place.parameter || place.storage.index() !== operation.storage.index()
                    || headers.types().kind(operation.type) !== "Void" || body === null
                    || (operation.kind !== "ReplaceParameter" && !headers.types().parameterAccess(body.callableType(), operation.parameter).owned())) {
                    throw new Error("Invalid parameter write");
                }
            } else if (place !== null && place.kind === "LocalPlace") {
                if ((operation.kind !== "InitializeLocal" && operation.kind !== "ConditionalLocalWrite" && operation.kind !== "ReplaceLocal")
                    || place.local.index() !== operation.local.index() || headers.types().kind(operation.type) !== "Void") {
                    throw new Error("Invalid local write");
                }
            } else if (place !== null && place.kind === "PayloadPlace") {
                if (place.guard === null || operation.kind !== "ReplacePayload" || headers.types().kind(operation.type) !== "Void") {
                    throw new Error("Invalid protected write");
                }
            } else if (place !== null && place.kind === "IndexPlace") {
                if (operation.kind !== "ReplaceIndex" || headers.types().kind(operation.type) !== "Void") throw new Error("Invalid element write");
            } else if (place === null || place.kind !== "FieldPlace" || (operation.kind !== "InitializeField" && operation.kind !== "ConditionalFieldWrite" && operation.kind !== "ReplaceField")
                || place.field.index() !== operation.field.index() || headers.types().kind(operation.type) !== "Void"
                || (operation.kind !== "InitializeField" && syntax.readonlyField(bindings.definition(place.field)))) {
                throw new Error("Invalid field write");
            }
        }
        if (operation.kind === "ClassQualifier") {
            const value = bindings.expressionValue(declaration, site);
            const owner = value === null ? null : value.classOwner();
            if (owner === null || owner.index() !== operation.declaration.index() || headers.types().kind(operation.type) !== "Void") {
                throw new Error("Crossed class qualifier");
            }
        }
        if (form.same(formThis) && ((arrow !== null && !captures(bodies, arrow, site, bindings.definition(declaration)))
            || (operation.kind !== "Receiver" && operation.kind !== "ReceiverCopy") || parent === null
            || (operation.kind === "ReceiverCopy" && headers.types().nominalCapability(operation.type) !== "ImplicitlyCopyable")
            || operation.type.index() !== headers.declaredType(syntax, parent).index())) throw new Error("Invalid receiver");
        if (form.same(formConstruct)) {
            const target = syntax.child(site, 0);
            const name = syntax.child(target, 0);
            const binding = bindings.expressionValue(declaration, name);
            const types = headers.types();
            const selected = bodies.actionAt(target);
            const identifier = bodies.actionAt(name);
            if (selected === null || selected.type.index() !== operation.type.index()
                || identifier === null || identifier.type.index() !== operation.type.index()
                || types.argumentCount(operation.type) !== syntax.childCount(target) - 1) {
                throw new Error("Crossed construction type");
            }
            if (operation.kind === "ResourceBuild") {
                const resource = bindings.coreValue(binding);
                if (resource === null || !resource.isResource() || !resource.id.same(operation.resource)
                    || resource.resourceKind() !== operation.resourceKind || selected.kind !== "ResourceConstructor" || identifier.kind !== "ResourceName"
                    || operation.resourceKind !== types.kind(operation.type) || types.resultType(operation.signature).index() !== operation.type.index()
                    || syntax.argumentCount(site) !== 1 || !types.parameterAccess(operation.signature, 0).owned()) {
                    throw new Error("Crossed resource constructor");
                }
            } else if (operation.kind === "FixedArrayZero" || operation.kind === "FixedArrayElements") {
                const collection = bindings.coreValue(binding);
                if (collection === null || !collection.isCollection() || collection.name !== "FixedArray"
                    || !collection.id.same(operation.collection) || types.kind(operation.type) !== "FixedArray"
                    || selected.kind !== "ArrayTarget" || identifier.kind !== "ArrayName"
                    || !selected.collection.same(operation.collection) || !identifier.collection.same(operation.collection)
                    || (operation.kind === "FixedArrayZero") !== (syntax.argumentCount(site) === 0)) {
                    throw new Error("Crossed array construction");
                }
            } else {
                const owner = binding === null ? null : binding.classOwner();
                if (operation.kind !== "Construct" || selected.kind !== "ConstructorTarget" || identifier.kind !== "ConstructorName"
                    || owner === null || types.nominalOwner(operation.type).index() !== owner.index()) {
                    throw new Error("Crossed class construction");
                }
                const initializer = bindings.initializer(owner);
                const actual = operation.initializer;
                if (initializer === null) {
                    if (actual !== null || syntax.childCount(site) !== 1) throw new Error("Invalid default construction");
                } else if (actual === null || actual.declaration.index() !== initializer.index()
                    || types.parameterCount(actual.signature) !== syntax.childCount(site) - 1
                    || types.kind(types.resultType(actual.signature)) !== "Void"
                    || (syntax.restricted(bindings.definition(initializer)) && (parent === null || parent.index() !== owner.index()))
                    || (types.argumentCount(operation.type) === 0
                        && actual.signature.index() !== headers.callableType(syntax, initializer).index())) {
                    throw new Error("Wrong class initializer");
                }
            }
            for (let slot: uint32 = 0; slot < types.argumentCount(operation.type); slot += 1) {
                const argument = syntax.child(target, slot + 1);
                checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(argument), context, null,
                    types.argument(operation.type, slot));
            }
            index = syntax.subtreeEnd(target) - 1;
            continue;
        }
        if (operation.kind === "LiteralSign") {
            if (!form.same(formUnaryPlus) && !form.same(formUnaryMinus)) throw new Error("Missing source sign");
            const operand = syntax.ungroup(syntax.child(site, 0));
            const literal = bodies.actionAt(operand);
            if (literal === null || literal.kind !== "Numeric" || operation.type.index() !== literal.type.index()) {
                throw new Error("Sign without its selected literal");
            }
        }
        if (operation.kind === "Await" || operation.kind === "Yield") {
            const modifier = syntax.functionModifier(bindings.definition(declaration));
            const operand = bodies.actionAt(syntax.child(site, 0));
            const types = headers.types();
            if (!form.same(operation.kind === "Await" ? formAwait : formYield) || arrow !== null || body === null || operand === null
                || modifier === null || !modifier.permits(form)) throw new Error("Crossed suspension");
            if (operation.reached() && types.kind(operand.type) === "Never") throw new Error("Unreachable suspension");
            for (let index: uint32 = 0; index < operation.count(); index += 1) {
                const holding = operation.at(index);
                if (holding.cut.index() !== site.index()) throw new Error("Crossed continuation");
                const input = bodies.actionIn(holding.source, context);
                if (!holding.prepared) {
                    if (input === null ? !bodies.hasHeader(holding.source, context, headerParameter)
                        : input.kind !== "BindLocal" && input.kind !== "DeclareLocal" && input.kind !== "CatchParameter") {
                        throw new Error("Missing continuation binding");
                    }
                } else if (input === null || syntax.subtreeEnd(holding.source) > site.index()) {
                    throw new Error("Unprepared continuation operand");
                }
            }
            if (operation.kind === "Await") {
                const input = types.kind(operand.type);
                if ((input !== "Task" && input !== "Never")
                    || (input === "Never" ? operand.type : types.argument(operand.type, 0)).index() !== operation.type.index()) {
                    throw new Error("Wrong completion payload");
                }
            } else if (types.kind(operation.type) !== "Void" || types.kind(headers.resultType(syntax, declaration)) !== "Sequence") {
                throw new Error("Wrong generator result");
            }
        }
        if (operation.kind === "Return") {
            const closure = arrow === null ? null : bodies.actionAt(arrow);
            const result = closure === null ? body === null ? null : body.resultType() : headers.types().resultType(closure.type);
            if (!sameTypeId(operation.type, result)) throw new Error("Wrong return type");
        }
        if (operation.kind === "MethodCall" || operation.kind === "SourceCall" || operation.kind === "ExternalCall" || operation.kind === "ResourceCall" || operation.kind === "ValueCall"
            || operation.kind === "TypeTest" || operation.kind === "ExplicitCopy" || operation.kind === "Convert" || operation.kind === "FinFrom") {
            if (!syntax.kind(site).same(formCall)) throw new Error("Not a call site");
            const callee = syntax.child(site, 0);
            const signature = operation.kind === "ValueCall" ? operation.signature : operation.target.type;
            if (!sameTypeId(bodies.actionTypeAt(callee), signature)
                || headers.types().parameterCount(signature) !== syntax.argumentCount(site)
                || headers.types().resultType(signature).index() !== operation.type.index()) {
                throw new Error("Crossed invocation signature");
            }
            if (operation.kind === "ValueCall" && operation.exclusiveCount() !== 0) {
                let first = callee.index();
                const limit = syntax.subtreeEnd(callee);
                for (let slot: uint32 = 0; slot < operation.exclusiveCount(); slot += 1) {
                    const supplier = operation.exclusiveAt(slot);
                    if (supplier.index() < first || supplier.index() >= limit || bodies.actionAt(supplier) === null) {
                        throw new Error("Crossed exclusive callable");
                    }
                    first = supplier.index() + 1;
                }
            }
            if (operation.kind === "FinFrom") {
                const list = syntax.typeArguments(site);
                const types = headers.types();
                if (list === null || syntax.childCount(list) !== 1 || operation.target.kind !== "FinFactory"
                    || !sameCore(bindings.finFactory(declaration, site), operation.target.collection)
                    || syntax.argumentCount(site) !== 1 || types.kind(types.parameterType(signature, 0)) !== "UInt32"
                    || types.kind(operation.type) !== "Union" || types.alternativeCount(operation.type) !== 2) {
                    throw new Error("Invalid Fin factory call");
                }
                const node = syntax.child(list, 0);
                const extent = bodies.actionTypeAt(node) ?? headers.typeAt(node);
                const absent = types.kind(types.alternative(operation.type, 0)) === "Absence" ? 0 : 1;
                const bounded = types.alternative(operation.type, 1 - absent);
                if (types.kind(types.alternative(operation.type, absent)) !== "Absence" || types.kind(bounded) !== "Fin"
                    || extent === null || types.argument(bounded, 0).index() !== extent.index()) throw new Error("Crossed Fin extent");
            }
            if (operation.kind !== "ValueCall" && !sameCallee(bodies.actionAt(syntax.ungroup(callee)), operation)) {
                throw new Error("Wrong source endpoint");
            }
            if (operation.kind === "ExternalCall"
                && (operation.acknowledgement !== null) !== syntax.external(headers.external.selected(syntax, operation.target.declaration)).unsafe()) {
                throw new Error("Crossed external call");
            }
            if (operation.kind === "MethodCall" || operation.kind === "SourceCall" || operation.kind === "ExternalCall") {
                const list = syntax.typeArguments(site);
                if (list !== null) {
                    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                        const node = syntax.child(list, slot);
                        const actual = operation.target.actuals === null ? null : headers.types().substitutionArgument(operation.target.actuals, slot);
                        const term = bodies.actionTypeAt(node) ?? headers.typeAt(node);
                        if (actual === null || !sameTypeId(term, actual)) throw new Error("Crossed explicit argument");
                    }
                }
            }
        }
        if (operation.kind === "MoveTarget" && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.operation)) {
            throw new Error("Crossed move intrinsic");
        }
        if (operation.kind === "ExplicitMove" || operation.kind === "MoveClosure") {
            if (!form.same(formCall) || syntax.childCount(site) !== 2
                || !sameCallee(bodies.actionAt(syntax.ungroup(syntax.child(site, 0))), operation)) {
                throw new Error("Wrong move target");
            }
            const leaf = syntax.ungroup(syntax.argument(site, 0));
            if (operation.kind === "MoveClosure") {
                const selection = bodies.actionAt(leaf);
                if (selection === null || selection.type.index() !== operation.type.index()) throw new Error("Wrong move operand");
                if (selection.kind !== "Closure" || !selection.moving || !syntax.kind(leaf).same(formArrow)) {
                    throw new Error("Missing moving literal");
                }
                moving = leaf;
                continue;
            }
            checkMovedOwner(syntax, bindings, headers, bodies, declaration, body, leaf, operation.type);
        }
        if (operation.kind === "ComptimeTarget" && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.operation)) {
            throw new Error("Crossed comptime intrinsic");
        }
        if (operation.kind === "Comptime") {
            const required: uint32 = template ? bodies.width(context) - 1 : 1;
            if (!form.same(formCall) || syntax.childCount(site) !== 2 || (operation.ready(0) === null) !== template
                || operation.resolvedCount() !== required
                || !sameCallee(bodies.actionAt(syntax.ungroup(syntax.child(site, 0))), operation)
                || !sameTypeId(bodies.actionTypeAt(syntax.argument(site, 0)), operation.type)) {
                throw new Error("Unresolved comptime expression");
            }
        }
        if (operation.kind === "OverflowTarget" && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.scope)) {
            throw new Error("Crossed overflow intrinsic");
        }
        if (operation.kind === "CheckOverflow") {
            const callee = syntax.ungroup(syntax.child(site, 0));
            const target = bodies.actionAt(callee);
            if (target === null || target.kind !== "OverflowTarget" || !target.scope.same(operation.scope)
                || syntax.childCount(site) !== 2 || !sameTypeId(bodies.actionTypeAt(syntax.child(site, 1)), operation.type)) {
                throw new Error("Wrong checked expression");
            }
        }
        if (operation.kind === "TypeTest") {
            const list = syntax.typeArguments(site);
            const signature = operation.target.type;
            if (list === null || syntax.childCount(list) !== 1
                || !sameTypeId(headers.typeAt(syntax.child(list, 0)), operation.target.pattern)
                || headers.types().kind(operation.type) !== "Boolean"
                || syntax.argumentCount(site) !== 1 || !headers.types().parameterAccess(signature, 0).read()
                || !sameTypeId(bodies.actionTypeAt(syntax.argument(site, 0)), headers.types().parameterType(signature, 0))) {
                throw new Error("Crossed type test");
            }
        }
        if (operation.kind === "PatternTarget" && !sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.operation)) {
            throw new Error("Crossed pattern intrinsic");
        }
        if (operation.kind === "CopyTarget") {
            const types = headers.types();
            if (!sameCore(bindings.coreValue(bindings.expressionValue(declaration, site)), operation.operation) || types.parameterCount(operation.type) !== 1
                || !types.parameterAccess(operation.type, 0).read()
                || types.parameterType(operation.type, 0).index() !== types.resultType(operation.type).index()) {
                throw new Error("Crossed copy operation");
            }
        }
        if (operation.kind === "ConversionTarget") {
            const receiver = bindings.coreValue(bindings.expressionValue(declaration, site));
            if (receiver === null || !receiver.isScalar() || !receiver.id.same(operation.scalar) || receiver.domain() !== operation.domain
                || headers.types().kind(headers.types().resultType(operation.type)) !== operation.domain) {
                throw new Error("Crossed scalar conversion");
            }
        }
        if (operation.kind === "FunctionValue" || operation.kind === "FunctionTarget"
            || operation.kind === "ExternalValue" || operation.kind === "ExternalTarget") {
            const value = operation.kind === "FunctionValue" || operation.kind === "ExternalValue";
            const definition = bindings.definition(operation.declaration);
            const external = headers.external.lookup(definition);
            const target = bindings.expressionValue(declaration, site);
            const family = target === null ? null : target.family;
            if (family === null || (value && (family.count() !== 1 || external !== null && syntax.external(external).unsafe()))
                || (external !== null) !== (operation.kind === "ExternalValue" || operation.kind === "ExternalTarget")
                || bindings.overload(family, operation.slot).index() !== operation.declaration.index()
                || !selectedArguments(syntax, bindings, operation.declaration, operation.actuals)
                || (operation.actuals === null && ((external === null && bodies.entryFor(operation.declaration) === null)
                    || operation.type.index() !== headers.callableType(syntax, operation.declaration).index()))
                || (operation.actuals !== null && value)) {
                throw new Error("Crossed function value");
            }
        }
        if ((operation.kind === "ReplaceParameter" || operation.kind === "InitializeParameter" || operation.kind === "ConditionalParameterWrite")
            && !form.same(formAssign)) throw new Error("Crossed parameter replacement");
        if (operation.kind === "ParameterRead" || operation.kind === "ParameterCopy" || operation.kind === "ParameterPlace") {
            if (body === null || (arrow !== null && !captures(bodies, arrow, site, syntax.parameter(bindings.definition(declaration), operation.parameter)))) {
                throw new Error("Unexpected declaration parameter");
            }
            if (operation.kind === "ParameterPlace"
                && headers.types().parameterAccess(body.callableType(), operation.parameter).read()) {
                throw new Error("Read parameter used as writable storage");
            }
            const expected = headers.types().parameterType(body.callableType(), operation.parameter);
            const target = bindings.expressionValue(declaration, site);
            if (target === null || target.slot() !== operation.parameter
                || expected.index() !== operation.storage.index()) throw new Error("Crossed parameter access");
        }
    }
    return nested;
}
