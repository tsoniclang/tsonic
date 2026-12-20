import { numericOperator } from "../syntax/events.js";
import { updateOperator } from "../check/arithmetic.js";
import type { Closure } from "../binding/closure.js";
import type { Bindings } from "../binding/scopes.js";
import type { Bodies, CheckedBody } from "../check/contexts.js";
import { ContextId, type DeclarationId, NodeId } from "../model/ids.js";
import { Choice } from "../platform/choice.js";
import { Control } from "../check/control.js";
import type { uint32 } from "../platform/core.js";
import type { Uint32Vector } from "../platform/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import type { Headers } from "../signatures/headers.js";
import { ApplicationEntry, ProgramData } from "./data.js";
import { checkAnnotation, checkClaims, checkContract, checkSignature } from "./declarations.js";
import { CheckedProgram } from "./program.js";

function checkExits(syntax: Syntax, bindings: Bindings, bodies: Bodies, body: CheckedBody): void {
    const control = new Control(syntax, body.body());
    const root = body.root();
    let count: uint32 = 0;
    let next: uint32 = 0;
    while (true) {
        const point = control.point();
        if (point === "End") break;
        if (point === "Enter") {
            const node = control.statement();
            const scope = bindings.scopeOf(node);
            if (scope.index() !== body.scope().index() + count || bindings.blockNode(scope).index() !== node.index()
                || bindings.ownerOf(scope)?.index() !== body.declaration().index()) throw new Error("Wrong block binding");
            count += 1;
            control.enter(next);
            continue;
        }
        if (point === "Leave") {
            const closed = control.leave();
            const exits = body.exits(bindings.scopeOf(closed.node));
            if (exits === null || exits.block.index() !== closed.node.index()
                || exits.first !== closed.first || exits.after !== next || exits.normal !== control.live()) {
                throw new Error("Crossed scope exits");
            }
            continue;
        }
        if (point === "Alternate") {
            control.alternate();
            continue;
        }
        if (point === "Join") {
            control.join();
            continue;
        }
        const statement = control.statement();
        const kind = syntax.kind(statement);
        const exit = next < root.exitCount() ? root.exit(next) : null;
        const terminal = exit !== null && exit.source.index() === statement.index();
        if (terminal) {
            if (!control.live() || exit.kind === "Normal" || (exit.kind === "Return" && kind !== "Return")) {
                throw new Error("Invalid terminal statement");
            }
            next += 1;
        } else if (control.live() && kind === "Return") throw new Error("Skipped return exit");
        const action = bodies.actionAt(statement);
        if (kind === "If" && (action?.kind !== "Branch"
            || (control.live() && (action.outcome === "Neither") !== terminal))) throw new Error("Unclosed branch");
        control.advance(terminal, action?.kind === "Branch" ? action.outcome : null);
    }
    if (control.live()) {
        const exit = root.exit(next);
        if (exit.kind !== "Normal" || exit.source.index() !== body.body().index()) throw new Error("Missing fallthrough");
        next += 1;
    }
    if (count !== body.scopeCount() || next !== root.exitCount()) throw new Error("Unconsumed body exit");
}

export function finish(closure: Closure, bindings: Bindings, headers: Headers, bodies: Bodies,
    selected: Choice<DeclarationId, Uint32Vector>): CheckedProgram {
    const syntax = closure.syntax;
    if (syntax.definitionCount() !== bindings.count() || headers.count() !== bindings.count()
        || bodies.contextCount() !== bindings.count() + bodies.instanceCount()) throw new Error("Unclosed module");
    for (let index: uint32 = 0; index < syntax.fileCount(); index += 1) {
        const file = syntax.file(index);
        if (!file.parsed.complete() || bodies.contextFor(file.root()) !== null) throw new Error("Unclosed module");
        for (let position = file.start; position < file.end(); position += 1) {
            const site = new NodeId(position);
            const kind = syntax.kind(site);
            if ((kind === "Link" || kind === "TypeLink") && bindings.link(site) === null) {
                throw new Error("Unresolved module binding");
            }
        }
    }
    let scopes: uint32 = 0;
    let entries: uint32 = 0;
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const declaration = bindings.declarationAt(position);
        const definition = syntax.definition(position);
        const name = syntax.definitionName(definition);
        const id = bodies.entryFor(declaration);
        const context = bodies.contextFor(definition);
        if (context === null) throw new Error("Unclosed module");
        if (bodies.context(context).declaration.index() !== position
            || bindings.definition(declaration).index() !== definition.index()
            || bindings.nameNode(declaration).index() !== name.index()
            || bodies.useAt(name, context) !== "DefiningName") {
            throw new Error("Inconsistent checked declaration");
        }
        const body = bodies.context(context).body;
        const list = syntax.typeParameters(definition);
        if (list !== null) {
            if (bodies.useAt(list, context) !== "TypeParameters") throw new Error("Missing type parameter list");
            for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                const binder = syntax.child(list, slot);
                const binding = syntax.child(binder, 0);
                const type = headers.typeAt(binder);
                if (type === null || headers.typeAt(binding)?.index() !== type.index()
                    || bodies.useAt(binder, context) !== "TypeParameter"
                    || bodies.useAt(binding, context) !== "TypeParameterName") throw new Error("Invalid type parameter");
                const variable = headers.types().variable(type);
                if (variable.declaration.index() !== declaration.index() || variable.position !== slot) {
                    throw new Error("Crossed type variable");
                }
                if (headers.types().constructorArity(type) !== 0) {
                    if (syntax.childCount(binder) !== 2) throw new Error("Missing constructor bound");
                    const bound = syntax.child(binder, 1);
                    const head = syntax.constraintHead(bound);
                    const argument = syntax.child(bound, 1);
                    if (bodies.useAt(bound, context) !== "ConstructorBound" || bodies.useAt(head, context) !== "TypeHead"
                        || bindings.typeBinding(head)?.kind !== "ConstructorBound" || bodies.useAt(argument, context) !== "ArityLiteral"
                        || headers.types().transferBound(declaration, slot) !== null) throw new Error("Invalid constructor binder");
                } else {
                    for (let index: uint32 = 1; index < syntax.childCount(binder); index += 1) {
                        const bound = syntax.child(binder, index);
                        const owner = checkContract(syntax, bindings, headers, bodies, context, bound);
                        if (owner === null) {
                            if (headers.types().transferBound(declaration, slot) === null) throw new Error("Missing transfer bound");
                        } else {
                            const head = syntax.constraintHead(bound);
                            for (let member = owner.index() + 1; member < bindings.count()
                                && syntax.containingDeclaration(member) === owner.index(); member += 1) {
                                if (headers.conformance.requirements.lookup(head.index(), member) === null) {
                                    throw new Error("Missing applied requirement");
                                }
                            }
                        }
                    }
                }
            }
        }
        if (syntax.kind(definition) === "Class") {
            const template = headers.declaredType(declaration);
            const types = headers.types();
            if (id !== null || body !== null || bodies.useAt(definition, context) !== "Class"
                || types.nominalOwner(template).index() !== position
                || types.argumentCount(template) !== syntax.typeParameterCount(definition)) throw new Error("Invalid class header");
            if (list !== null) {
                for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                    if (types.argument(template, slot).index() !== headers.typeAt(syntax.child(list, slot))?.index()) {
                        throw new Error("Crossed class argument");
                    }
                }
            }
            const claims = syntax.implementations(definition);
            if (claims !== null) checkClaims(syntax, bindings, headers, bodies, declaration, context, claims);
            const annotation = syntax.decorator(definition);
            const role = bindings.referenceRole(declaration);
            if ((role === null) !== (annotation === null)) throw new Error("Crossed class decorator");
            if (annotation !== null) {
                const site = syntax.child(annotation, 0);
                const value = bindings.moduleValue(site);
                if (bodies.useAt(annotation, context) !== "Decorator" || bodies.useAt(site, context) !== "DecoratorName"
                    || value === "Absence" || value?.kind !== "ReferenceDecorator" || value.position !== role) throw new Error("Invalid class decorator");
            }
            continue;
        }
        if (syntax.kind(definition) === "Interface") {
            const self = headers.typeAt(definition);
            if (id !== null || body !== null || bodies.useAt(definition, context) !== "Interface"
                || self === null || headers.types().selfOwner(self).index() !== position) throw new Error("Invalid interface");
            continue;
        }
        if (syntax.kind(definition) === "TypeAlias") {
            if (id !== null || body !== null || bodies.useAt(definition, context) !== "TypeAlias") {
                throw new Error("Invalid alias context");
            }
            checkAnnotation(bindings, headers, bodies, syntax.aliasTarget(definition), bindings.extent(declaration),
                context, null, headers.declaredType(declaration));
            continue;
        }
        const parent = bindings.parent(declaration);
        if (parent !== null) {
            for (let slot: uint32 = 0; slot < syntax.namePosition(definition); slot += 1) {
                const modifier = syntax.child(definition, slot);
                if (bodies.useAt(modifier, context) !== syntax.kind(modifier)) throw new Error("Crossed member modifier");
            }
        }
        if (syntax.kind(definition) === "Field") {
            if (parent === null || bindings.member(parent, name, "Instance")?.index() !== position
                || body !== null || id !== null || bodies.useAt(definition, context) !== "Field"
                || headers.typeAt(name)?.index() !== headers.declaredType(declaration).index()) throw new Error("Invalid field");
            checkAnnotation(bindings, headers, bodies, syntax.fieldType(definition), bindings.extent(declaration),
                context, null, headers.declaredType(declaration));
            continue;
        }
        const constructor = syntax.kind(definition) === "Constructor";
        if (constructor && (parent === null || bindings.initializer(parent)?.index() !== position
            || headers.types().kind(headers.resultType(declaration)) !== "Void")) throw new Error("Invalid constructor");
        const form = syntax.kind(definition);
        const key = syntax.operatorKey(definition);
        if (key !== null) {
            const base = syntax.child(key, 0);
            const slot = bindings.operatorMethod(declaration);
            if (parent === null || slot === null || bindings.operatorFamily(parent, slot.operator) !== slot.family
                || bindings.moduleValue(base) !== slot.table || bodies.useAt(key, context) !== "OperatorKey"
                || bodies.useAt(base, context) !== "OperatorBase") throw new Error("Invalid operator key");
        } else if ((form === "Requirement" || form === "Method" || form === "StaticMethod") && (parent === null
            || bindings.member(parent, name, form === "StaticMethod" ? "Static" : "Instance")?.index() !== position)) {
            throw new Error("Crossed method");
        }
        const receiver = syntax.receiver(definition);
        if (receiver !== null) {
            const binding = syntax.child(receiver, 0);
            const type = parent === null ? null : headers.typeAt(bindings.definition(parent));
            if (type === null || bodies.useAt(receiver, context) !== "ReceiverParameter"
                || bodies.useAt(binding, context) !== "ReceiverName" || headers.typeAt(binding)?.index() !== type.index()
                || headers.typeAt(receiver)?.index() !== type.index()) throw new Error("Wrong explicit receiver");
            checkAnnotation(bindings, headers, bodies, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), context, null, type);
        }
        const annotation = constructor ? null : syntax.result(definition);
        if (form === "Requirement") {
            if (id !== null || body !== null || bodies.useAt(definition, context) !== "Requirement" || parent === null
                || syntax.kind(bindings.definition(parent)) !== "Interface") throw new Error("Invalid requirement");
            checkSignature(syntax, bindings, headers, bodies, declaration, context, annotation, bindings.extent(declaration));
            continue;
        }
        const block = syntax.body(definition);
        const scope = bindings.blockScope(declaration);
        if (body === null) throw new Error("Missing checked body");
        scopes += body.scopeCount();
        const template = syntax.isTemplate(position);
        const expectedRole = constructor ? template ? "ConstructorTemplate" : "Constructor"
            : form === "Method" ? template ? "MethodTemplate" : "Method"
            : form === "StaticMethod" ? template ? "StaticMethodTemplate" : "StaticMethod"
            : template ? "FunctionTemplate" : "Function";
        if (!template) {
            if (id === null || id.index() !== entries || bodies.contextOf(id).index() !== context.index()) {
                throw new Error("Missing entry or context");
            }
            entries += 1;
        } else {
            if (id !== null) throw new Error("Template is not a concrete entry");
            const width = bodies.width(context);
            for (let slot: uint32 = 1; slot < width; slot += 1) {
                const concrete = bodies.context(new ContextId(context.index() + slot));
                if (concrete.instance === null || concrete.declaration.index() !== position
                    || concrete.entry === null || concrete.entry.index() !== entries
                    || bodies.contextOf(concrete.entry).index() !== context.index() + slot
                    || concrete.body === null || concrete.instance.signature.index() !== concrete.body.callableType().index()
                    || headers.types().open(concrete.instance.signature) || concrete.body.root() !== body.root()) {
                    throw new Error("Unclosed template instance");
                }
                entries += 1;
            }
        }
        if (bindings.blockNode(scope).index() !== block.index()
            || (annotation !== null && headers.annotation(declaration).index() !== annotation.index())
            || body.declaration().index() !== declaration.index()
            || body.functionNode().index() !== definition.index()
            || body.scope().index() !== scope.index() || body.body().index() !== block.index()
            || body.callableType().index() !== headers.callableType(declaration).index()
            || body.resultType().index() !== headers.resultType(declaration).index()
            || bodies.useAt(definition, context) !== expectedRole
            || bodies.useAt(block, context) !== "Block"
            || bodies.exitOf(scope, context) !== body.root()) {
            throw new Error("Inconsistent checked entry");
        }
        const end = bindings.extent(declaration);
        checkExits(syntax, bindings, bodies, body);
        for (let index = block.index() + 1; index < end; index += 1) {
            const site = new NodeId(index);
            if (syntax.kind(site) === "Block") {
                if (bodies.useAt(site, context) !== "Block") throw new Error("Missing nested block");
                continue;
            }
            if (syntax.kind(site) === "TypeArguments") {
                if (bodies.useAt(site, context) !== "TypeArguments") throw new Error("Missing call type arguments");
                const last = syntax.subtreeEnd(site);
                for (let slot: uint32 = 0; slot < syntax.childCount(site); slot += 1) {
                    const root = syntax.child(site, slot);
                    const type = headers.typeAt(root);
                    if (type === null) throw new Error("Missing call annotation");
                    checkAnnotation(bindings, headers, bodies, root, syntax.subtreeEnd(root), context, null, type);
                }
                index = last - 1;
                continue;
            }
            const operation = bodies.actionAt(site);
            if (operation === null || bodies.useAt(site, context) !== operation.kind) throw new Error("Missing body action");
            const form = syntax.kind(site);
            if ((form === "IntegerLiteral" || form === "FloatLiteral") !== (operation.kind === "Numeric")) {
                throw new Error("Numeric payload outside its source literal");
            }
            if (form === "If") {
                const test = bodies.actionAt(syntax.child(site, 0));
                const type = test === null ? null : headers.types().kind(test.type);
                if (operation.kind !== "Branch" || (type !== "Boolean" && type !== "Never")
                    || (type === "Never" && operation.outcome !== "Neither")) throw new Error("Invalid discriminator");
            }
            if (form === "Let" || form === "Const" || form === "UninitializedLet") {
                const name = syntax.child(site, 0);
                const binding = bodies.actionAt(name);
                if (operation.kind !== (form === "UninitializedLet" ? "DeclareLocal" : "BindLocal")
                    || operation.local.index() !== index || binding?.kind !== "LocalName" || binding.local.index() !== index
                    || binding.type.index() !== operation.type.index() || headers.types().kind(operation.type) === "Void") {
                    throw new Error("Missing local declaration");
                }
                const annotation = syntax.localType(site);
                if (annotation !== null) {
                    const after = syntax.subtreeEnd(annotation);
                    checkAnnotation(bindings, headers, bodies, annotation, after, context, null, operation.type);
                    index = after - 1;
                }
                continue;
            }
            if (operation.kind === "LocalRead" || operation.kind === "LocalCopy" || operation.kind === "LocalPlace") {
                const binding = bindings.value(syntax, scope, site);
                if (form !== "ValueName" || binding === "Absence" || binding?.kind !== "Local"
                    || binding.declaration.index() !== operation.local.index() || operation.local.index() >= index
                    || bodies.actionAt(operation.local)?.type.index() !== operation.storage.index()
                    || (operation.kind === "LocalPlace" && syntax.kind(operation.local) === "Const")) {
                    throw new Error("Crossed local use");
                }
            }
            if (form === "Member") {
                const base = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
                const selector = syntax.child(site, 1);
                const member = bodies.actionAt(selector);
                if (operation.kind === "MethodTarget") {
                    const bound = operation.bound;
                    const contract = bound === null ? null : bindings.typeBinding(bound);
                    const owner = base?.kind === "ClassQualifier" ? base.declaration : contract?.kind === "Source" ? contract.owner
                        : base !== null && headers.types().kind(base.type) === "Nominal" ? headers.types().nominalOwner(base.type) : null;
                    if (base === null || member?.kind !== "MethodName" || owner === null
                        || member.bound?.index() !== bound?.index()
                        || (bound !== null && (contract?.kind !== "Source" || headers.types().kind(base.type) !== "Variable"
                            || headers.conformance.contracts.atHead(bound).receiver.index() !== base.type.index()
                            || (operation.actuals === null && headers.conformance.requirements.lookup(bound.index(), operation.declaration.index()) !== operation.type.index())))
                        || operation.actuals !== member.actuals
                        || (operation.actuals?.count() ?? 0) !== syntax.typeParameterCount(bindings.definition(operation.declaration))
                        || operation.base.index() !== syntax.child(site, 0).index()
                        || member.declaration.index() !== operation.declaration.index()
                        || member.base.index() !== operation.base.index() || member.type.index() !== operation.type.index()
                        || member.access !== operation.access || (base.kind === "ClassQualifier") !== (operation.access === "Static")
                        || (operation.access !== "Static" && headers.receiverAccess(operation.declaration) !== operation.access)
                        || bindings.member(owner, selector,
                            operation.access === "Static" ? "Static" : "Instance")?.index() !== operation.declaration.index()) {
                        throw new Error("Crossed method selection");
                    }
                } else if (base === null || member?.kind !== "FieldName" || (operation.kind !== "FieldRead"
                    && operation.kind !== "FieldCopy" && operation.kind !== "FieldPlace")
                    || member.field.index() !== operation.field.index() || member.type.index() !== operation.storage.index()
                    || (operation.place !== null && operation.place.storage.index() !== member.type.index())
                    || bindings.member(headers.types().nominalOwner(base.type), selector, "Instance")?.index() !== operation.field.index()) {
                    throw new Error("Crossed field selection");
                }
            }
            if (!template && (operation.kind === "SourceCall" || operation.kind === "MethodCall"
                || operation.kind === "OperatorCall" || operation.kind === "OperatorUpdate")) {
                const named = operation.kind === "SourceCall" || operation.kind === "MethodCall";
                const chosen = named ? operation.target.declaration : operation.declaration;
                const expected = named ? operation.target.type : operation.signature;
                const selected = bodies.selectedEntry(site, bodies.context(context), chosen);
                if (selected === null || bodies.entry(selected).declaration().index() !== chosen.index()
                    || bodies.entry(selected).callableType().index() !== expected.index()) throw new Error("Crossed executable");
            }
            if (operation.kind === "OperatorCall" || operation.kind === "OperatorUpdate") {
                const slot = bindings.operatorMethod(operation.declaration);
                const update = operation.kind === "OperatorUpdate";
                const types = headers.types();
                const left = bodies.actionAt(syntax.child(site, 0));
                const right = bodies.actionAt(syntax.child(site, 1));
                if (slot === null || operation.operator !== slot.operator
                    || operation.operator !== (update ? updateOperator(form) : numericOperator(form))
                    || (operation.actuals?.count() ?? 0) !== syntax.typeParameterCount(bindings.definition(operation.declaration))
                    || (operation.actuals === null && headers.callableType(operation.declaration).index() !== operation.signature.index())
                    || types.parameterCount(operation.signature) !== 2 || left === null || right === null
                    || !((types.kind(left.type) === "Nominal" && bindings.operatorFamily(types.nominalOwner(left.type), slot.operator) === slot.family)
                        || (types.kind(right.type) === "Nominal" && bindings.operatorFamily(types.nominalOwner(right.type), slot.operator) === slot.family))
                    || (!update && types.resultType(operation.signature).index() !== operation.type.index())) {
                    throw new Error("Crossed operator selection");
                }
            }
            if (operation.kind === "Compound" || operation.kind === "OperatorUpdate") {
                const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
                if ((place?.kind !== "FieldPlace" && place?.kind !== "LocalPlace" && place?.kind !== "ParameterPlace")
                    || (operation.kind === "Compound" && headers.types().kind(place.type) !== operation.domain)
                    || headers.types().kind(operation.type) !== "Void") throw new Error("Invalid compound assignment");
            }
            if (form === "Assign") {
                const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
                if (place?.kind === "ParameterPlace") {
                    if (operation.kind !== "ReplaceParameter" || operation.parameter !== place.parameter
                        || headers.types().kind(operation.type) !== "Void") throw new Error("Invalid parameter write");
                } else if (place?.kind === "LocalPlace") {
                    if ((operation.kind !== "InitializeLocal" && operation.kind !== "ConditionalLocalWrite" && operation.kind !== "ReplaceLocal")
                        || place.local.index() !== operation.local.index() || headers.types().kind(operation.type) !== "Void") {
                        throw new Error("Invalid local write");
                    }
                } else if (place?.kind !== "FieldPlace" || (operation.kind !== "InitializeField" && operation.kind !== "ConditionalFieldWrite" && operation.kind !== "ReplaceField")
                    || place.field.index() !== operation.field.index() || headers.types().kind(operation.type) !== "Void"
                    || (operation.kind !== "InitializeField" && syntax.readonlyField(bindings.definition(place.field)))) {
                    throw new Error("Invalid field write");
                }
            }
            if (operation.kind === "ClassQualifier") {
                const value = bindings.value(syntax, scope, site);
                if (value === "Absence" || value?.kind !== "Constructor"
                    || value.owner.index() !== operation.declaration.index() || headers.types().kind(operation.type) !== "Void") {
                    throw new Error("Crossed class qualifier");
                }
            }
            if (form === "This" && ((operation.kind !== "Receiver" && operation.kind !== "ReceiverCopy") || parent === null
                || (operation.kind === "ReceiverCopy" && headers.types().nominalCapability(operation.type) !== "ImplicitlyCopyable")
                || operation.type.index() !== headers.declaredType(parent).index())) throw new Error("Invalid receiver");
            if (form === "Construct") {
                const target = syntax.child(site, 0);
                const name = syntax.child(target, 0);
                const binding = bindings.value(syntax, scope, name);
                const types = headers.types();
                if (operation.kind !== "Construct"
                    || bodies.useAt(target, context) !== "ConstructorTarget" || bodies.useAt(name, context) !== "ConstructorName"
                    || bodies.actionAt(target)?.type.index() !== operation.type.index()
                    || bodies.actionAt(name)?.type.index() !== operation.type.index()
                    || binding === "Absence" || binding?.kind !== "Constructor"
                    || types.nominalOwner(operation.type).index() !== binding.owner.index()
                    || types.argumentCount(operation.type) !== syntax.childCount(target) - 1) {
                    throw new Error("Crossed class construction");
                }
                const initializer = bindings.initializer(binding.owner);
                const actual = operation.initializer;
                if (initializer === null) {
                    if (actual !== null || syntax.childCount(site) !== 1) throw new Error("Invalid default construction");
                } else if (actual === null || actual.declaration.index() !== initializer.index()
                    || types.parameterCount(actual.signature) !== syntax.childCount(site) - 1
                    || types.kind(types.resultType(actual.signature)) !== "Void"
                    || (syntax.restricted(bindings.definition(initializer)) && parent?.index() !== binding.owner.index())
                    || (types.argumentCount(operation.type) === 0
                        && actual.signature.index() !== headers.callableType(initializer).index())) {
                    throw new Error("Wrong class initializer");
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
                if (form !== "UnaryPlus" && form !== "UnaryMinus") throw new Error("Missing source sign");
                const operand = syntax.ungroup(syntax.child(site, 0));
                const literal = bodies.actionAt(operand);
                if (literal?.kind !== "Numeric" || operation.type.index() !== literal.type.index()) {
                    throw new Error("Sign without its selected literal");
                }
            }
            if (operation.kind === "Return" && operation.type.index() !== body.resultType().index()) {
                throw new Error("Wrong return type");
            }
            if (operation.kind === "MethodCall" || operation.kind === "SourceCall" || operation.kind === "ValueCall" || operation.kind === "TypeTest" || operation.kind === "ExplicitCopy" || operation.kind === "Convert") {
                if (syntax.kind(site) !== "Call") throw new Error("Not a call site");
                const callee = syntax.child(site, 0);
                const signature = operation.kind === "ValueCall" ? operation.signature : operation.target.type;
                if (bodies.actionAt(callee)?.type.index() !== signature.index()
                    || headers.types().parameterCount(signature) !== syntax.argumentCount(site)
                    || headers.types().resultType(signature).index() !== operation.type.index()) {
                    throw new Error("Crossed invocation signature");
                }
                if (operation.kind !== "ValueCall" && bodies.actionAt(syntax.ungroup(callee)) !== operation.target) {
                    throw new Error("Wrong source endpoint");
                }
            }
            if (operation.kind === "OverflowTarget" && bindings.value(syntax, scope, site) !== operation.scope) {
                throw new Error("Crossed overflow intrinsic");
            }
            if (operation.kind === "CheckOverflow") {
                const callee = syntax.ungroup(syntax.child(site, 0));
                const target = bodies.actionAt(callee);
                if (target?.kind !== "OverflowTarget" || target.scope !== operation.scope
                    || syntax.childCount(site) !== 2 || bodies.actionAt(syntax.child(site, 1))?.type.index() !== operation.type.index()) {
                    throw new Error("Wrong checked expression");
                }
            }
            if (operation.kind === "TypeTest") {
                const list = syntax.typeArguments(site);
                const signature = operation.target.type;
                if (list === null || syntax.childCount(list) !== 1
                    || headers.typeAt(syntax.child(list, 0))?.index() !== operation.target.pattern.index()
                    || headers.types().kind(operation.type) !== "Boolean"
                    || syntax.argumentCount(site) !== 1 || headers.types().parameterAccess(signature, 0) !== "ReadArgument"
                    || bodies.actionAt(syntax.argument(site, 0))?.type.index() !== headers.types().parameterType(signature, 0).index()) {
                    throw new Error("Crossed type test");
                }
            }
            if (operation.kind === "PatternTarget" && bindings.value(syntax, scope, site) !== operation.operation) {
                throw new Error("Crossed pattern intrinsic");
            }
            if (operation.kind === "CopyTarget") {
                const types = headers.types();
                if (bindings.value(syntax, scope, site) !== operation.operation || types.parameterCount(operation.type) !== 1
                    || types.parameterAccess(operation.type, 0) !== "ReadArgument"
                    || types.parameterType(operation.type, 0).index() !== types.resultType(operation.type).index()) {
                    throw new Error("Crossed copy operation");
                }
            }
            if (operation.kind === "ConversionTarget") {
                const receiver = bindings.value(syntax, scope, site);
                if (receiver !== operation.scalar || headers.types().kind(headers.types().resultType(operation.type)) !== receiver.domain) {
                    throw new Error("Crossed scalar conversion");
                }
            }
            if (operation.kind === "FunctionValue" || operation.kind === "FunctionTarget") {
                const target = bindings.value(syntax, scope, site);
                if (target === null || target === "Absence" || target.kind !== "Family"
                    || (operation.kind === "FunctionValue" && target.count() !== 1)
                    || target.at(operation.slot).index() !== operation.declaration.index()
                    || (operation.actuals?.count() ?? 0) !== syntax.typeParameterCount(bindings.definition(operation.declaration))
                    || (operation.actuals === null && (bodies.entryFor(operation.declaration) === null
                        || operation.type.index() !== headers.callableType(operation.declaration).index()))
                    || (operation.actuals !== null && operation.kind === "FunctionValue")) {
                    throw new Error("Crossed function value");
                }
            }
            if (operation.kind === "ReplaceParameter") {
                const place = bodies.actionAt(syntax.ungroup(syntax.child(site, 0)));
                if (place?.kind !== "ParameterPlace" || place.parameter !== operation.parameter
                    || headers.types().kind(operation.type) !== "Void") throw new Error("Crossed parameter replacement");
            }
            if (operation.kind === "ParameterRead" || operation.kind === "ParameterCopy" || operation.kind === "ParameterPlace") {
                if (operation.kind === "ParameterPlace"
                    && headers.types().parameterAccess(body.callableType(), operation.parameter) !== "MutArgument") {
                    throw new Error("Read parameter used as writable storage");
                }
                const expected = headers.types().parameterType(body.callableType(), operation.parameter);
                const target = bindings.value(syntax, scope, site);
                if (target === null || target === "Absence" || target.kind !== "Parameter" || target.slot !== operation.parameter
                    || expected.index() !== operation.storage.index()) throw new Error("Crossed parameter access");
            }
        }
        checkSignature(syntax, bindings, headers, bodies, declaration, context, annotation, block.index());
    }
    if (scopes + syntax.fileCount() !== bindings.scopeCount() || entries !== bodies.count()) throw new Error("Unclosed module");
    if (!selected.isLeft()) {
        const roots = selected.right();
        if (roots !== closure.roots || roots.count() === 0) throw new Error("No library root");
        for (let position: uint32 = 0; position < roots.count(); position += 1) syntax.file(roots.at(position));
        return new CheckedProgram(new ProgramData(syntax, bindings, headers, bodies, Choice.right(roots)));
    }
    const root = bodies.entryFor(selected.left());
    if (root === null) throw new Error("No published application entry");
    const file = syntax.file(closure.roots.at(0));
    const name = file.findName("main");
    if (closure.roots.count() !== 1 || name === null || bindings.exportedValue(name)?.at(0).index() !== selected.left().index()) {
        throw new Error("Crossed application root");
    }
    const published = new ApplicationEntry(file.position, root);
    return new CheckedProgram(new ProgramData(syntax, bindings, headers, bodies, Choice.left(published)));
}
