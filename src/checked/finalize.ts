import { is, move, Error, type owned, type uint32 } from "../platform/core.js";
import { type Family } from "../names/symbol.js";
import { legacyAliasTarget, legacyBody, legacyConstantValue, legacyConstraintHead, legacyDecorator,
    legacyDefinitionName, legacyFieldType, legacyImplementations, legacyIsTemplate, legacyKind,
    legacyLocalType, legacyNamePosition, legacyOperatorKey, legacyParameterCount, legacyReceiver,
    legacyResult, legacyTypeParameterCount, legacyTypeParameters, formClass, formConstructor,
    formExternalFunction, formField, formInterface, formLink, formMethod, formModuleConstant,
    formRequirement, formStaticMethod, formTypeAlias, formTypeLink } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { kindInterface, kindNominal, kindVoid } from "../types/domains.js";
import { actModuleConstant } from "../check/action-kinds.js";
import { callableUse, modifierUse, headerArityLiteral, headerBlock, headerClass, headerConstructorBound,
    headerDecorator, headerDecoratorName, headerDefiningName, headerExternalFunction, headerField, headerInterface,
    headerOperatorBase, headerOperatorKey, headerReceiverName, headerReceiverParameter, headerRequirement,
    headerStaticBound, headerTypeAlias, headerTypeHead, headerTypeParameter, headerTypeParameterName,
    headerTypeParameters } from "../check/header-uses.js";
import { checkOperations } from "./operations.js";
import type { Bindings } from "../names/scopes.js";
import type { Bodies } from "../check/body-data.js";
import { type DeclarationId, sameDeclarationId } from "../names/declaration.js";
import { sameTypeId } from "../types/type-rows.js";
import { type ContextDomain, type WitnessDomain } from "../base/ids.js";
import { type Node } from "../syntax/node.js";
import { chooseLeft, chooseRight } from "../platform/choice.js";
import { checkExits } from "./exits.js";
import type { Uint32Vector } from "../base/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import { ApplicationEntry, ProgramData } from "./data.js";
import { checkAnnotation, checkClaims, checkContract, checkSignature } from "./declarations.js";
import { CheckedProgram } from "./program.js";

export function finish(roots: owned<Uint32Vector>, bindings: owned<Bindings>, headers: owned<Headers>, bodies: owned<Bodies>,
    selected: DeclarationId | null): CheckedProgram {
    const syntax = bindings.syntax();
    if (syntax.definitionCount() !== bindings.count() || headers.count() !== bindings.count()
        || bodies.contextCount() !== bindings.count() + bodies.instanceCount()) throw new Error("Unclosed module");
    for (let index: uint32 = 0; index < syntax.fileCount(); index += 1) {
        const file = syntax.file(index);
        if (!file.parsed.complete() || bodies.contextFor(file.root()) !== null) throw new Error("Unclosed module");
        for (let position = file.start; position < file.end(); position += 1) {
            const site = new Id<Node>(position);
            const kind = legacyKind(syntax, site);
            if ((kind.same(formLink) || kind.same(formTypeLink)) && bindings.link(site) === null) {
                throw new Error("Unresolved module binding");
            }
        }
    }
    const interfaces = bodies.interfaces();
    const types = headers.types();
    for (let position: uint32 = 0; position < interfaces.tableCount(); position += 1) {
        const witness = interfaces.table(new Id<WitnessDomain>(position));
        const owner = witness.owner.position;
        const claim = headers.contracts.atHead(witness.head);
        const receiver = types.nominalOwner(witness.source);
        if (!witness.ready || !types.kind(witness.source).same(kindNominal) || !types.kind(witness.destination).same(kindInterface)
            || types.open(witness.source) || types.open(witness.destination) || types.nominalOwner(witness.destination).position !== owner
            || claim.environment.owner.position !== owner || types.nominalOwner(claim.receiver).position !== receiver.position) {
            throw new Error("Invalid closed interface witness");
        }
        const end = owner + witness.count() + 1;
        if (end < syntax.definitionCount() && syntax.belongsTo(end, owner)) throw new Error("Incomplete witness");
        for (let index = owner + 1; index < end; index += 1) {
            const slot = witness.at(index - owner - 1);
            const target = slot.target;
            const entry = bodies.entry(bodies.targetEntry(target));
            if (slot.requirement.position !== index || !syntax.belongsTo(index, owner)
                || !sameDeclarationId(headers.implementation(claim.head, slot.requirement), target.declaration)
                || !sameDeclarationId(bindings.parent(target.declaration), receiver)
                || entry.declaration().position !== target.declaration.position
                || entry.callableType().position !== slot.signature.position
                || !headers.receiverAccess(syntax, target.declaration).same(headers.receiverAccess(syntax, slot.requirement))
                || (target.specialization !== null && !sameTypeId(bodies.instance(target.specialization).receiver, witness.source))) {
                throw new Error("Crossed interface implementation");
            }
        }
    }
    let scopes: uint32 = 0;
    let entries: uint32 = 0;
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const declaration = bindings.declarationAt(position);
        const definition = syntax.definition(position);
        const name = legacyDefinitionName(syntax, definition);
        const id = bodies.entryFor(declaration);
        const context = bodies.contextFor(definition);
        if (context === null) throw new Error("Unclosed module");
        if (bodies.context(context).declaration.position !== position
            || bindings.definition(declaration).position !== definition.position
            || bindings.nameNode(declaration).position !== name.position
            || !bodies.hasHeader(name, context, headerDefiningName)) {
            throw new Error("Inconsistent checked declaration");
        }
        const unit = bodies.context(context);
        const body = unit.body;
        const list = legacyTypeParameters(syntax, definition);
        if (list !== null) {
            if (!bodies.hasHeader(list, context, headerTypeParameters)) throw new Error("Missing type parameter list");
            for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                const binder = syntax.child(list, slot);
                const binding = syntax.child(binder, 0);
                const type = headers.typeAt(binder);
                if (type === null || !sameTypeId(headers.typeAt(binding), type)
                    || !bodies.hasHeader(binder, context, headerTypeParameter)
                    || !bodies.hasHeader(binding, context, headerTypeParameterName)) throw new Error("Invalid type parameter");
                const variable = headers.types().variable(type);
                if (variable.declaration.position !== declaration.position || variable.position !== slot) {
                    throw new Error("Crossed type variable");
                }
                const domain = headers.types().staticDomain(type);
                if (domain !== null) {
                    const bound = syntax.child(binder, 1);
                    const head = legacyConstraintHead(syntax, bound);
                    const argument = syntax.child(bound, 1);
                    if (syntax.childCount(binder) !== 2 || syntax.childCount(bound) !== 2
                        || !bodies.hasHeader(bound, context, headerStaticBound) || !bodies.hasHeader(head, context, headerTypeHead)) {
                        throw new Error("Invalid static binder");
                    }
                    const operation = bindings.coreType(head);
                    if (operation === null || !operation.isComptimeOperation()
                        || !sameTypeId(headers.typeAt(argument), domain)) throw new Error("Invalid static binder");
                    checkAnnotation(bindings, headers, bodies, argument, syntax.subtreeEnd(bound), context, null, domain);
                } else if (headers.types().constructorArity(type) !== 0) {
                    if (syntax.childCount(binder) !== 2) throw new Error("Missing constructor bound");
                    const bound = syntax.child(binder, 1);
                    const head = legacyConstraintHead(syntax, bound);
                    const argument = syntax.child(bound, 1);
                    if (!bodies.hasHeader(bound, context, headerConstructorBound) || !bodies.hasHeader(head, context, headerTypeHead)) {
                        throw new Error("Invalid constructor binder");
                    }
                    const operation = bindings.coreType(head);
                    if (operation === null || !operation.isConstructorBound() || !bodies.hasHeader(argument, context, headerArityLiteral)
                        || headers.types().bounds.threadConstrained(declaration, slot) || headers.types().bounds.transferBound(declaration, slot) !== null) throw new Error("Invalid constructor binder");
                } else {
                    for (let index: uint32 = 1; index < syntax.childCount(binder); index += 1) {
                        const bound = syntax.child(binder, index);
                        const owner = checkContract(syntax, bindings, headers, bodies, context, bound);
                        if (owner === null) {
                            const capability = bindings.coreType(legacyConstraintHead(syntax, bound));
                            if (capability === null || !capability.isCapability()) throw new Error("Missing capability");
                            const requirement = capability.threadRequirement();
                            if (requirement !== null) {
                                if (!headers.types().bounds.threadBound(declaration, slot, requirement)) throw new Error("Missing thread bound");
                            } else if (headers.types().bounds.transferBound(declaration, slot) === null) throw new Error("Missing transfer bound");
                        } else {
                            const head = legacyConstraintHead(syntax, bound);
                            for (let member = owner.position + 1; member < bindings.count()
                                && syntax.belongsTo(member, owner.position); member += 1) {
                                if (headers.requirementType(head, bindings.declarationAt(member)) === null) {
                                    throw new Error("Missing applied requirement");
                                }
                            }
                        }
                    }
                }
            }
        }
        const decorator = legacyDecorator(syntax, definition);
        const role = bindings.decorator(declaration);
        if ((role === null) !== (decorator === null)) throw new Error("Crossed declaration decorator");
        if (decorator !== null) {
            const site = syntax.child(decorator, 0);
            const resolved = bindings.coreValue(bindings.value(site));
            if (!bodies.hasHeader(decorator, context, headerDecorator) || !bodies.hasHeader(site, context, headerDecoratorName)
                || role === null || resolved === null || !resolved.id.same(role.id)
                || (role.isReferenceDecorator() ? !legacyKind(syntax, definition).same(formClass) : !legacyKind(syntax, definition).same(formMethod))) {
                throw new Error("Invalid declaration decorator");
            }
        }
        if (legacyKind(syntax, definition).same(formClass)) {
            const template = headers.declaredType(syntax, declaration);
            const types = headers.types();
            if (id !== null || body !== null || !bodies.hasHeader(definition, context, headerClass)
                || types.nominalOwner(template).position !== position
                || types.argumentCount(template) !== legacyTypeParameterCount(syntax, definition)) throw new Error("Invalid class header");
            if (list !== null) {
                for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
                    if (!sameTypeId(types.argument(template, slot), headers.typeAt(syntax.child(list, slot)))) {
                        throw new Error("Crossed class argument");
                    }
                }
            }
            const claims = legacyImplementations(syntax, definition);
            if (claims !== null) checkClaims(syntax, bindings, headers, bodies, declaration, context, claims);
            continue;
        }
        if (legacyKind(syntax, definition).same(formInterface)) {
            const self = headers.typeAt(definition);
            if (id !== null || body !== null || !bodies.hasHeader(definition, context, headerInterface)
                || self === null || headers.types().selfOwner(self).position !== position) throw new Error("Invalid interface");
            continue;
        }
        if (legacyKind(syntax, definition).same(formModuleConstant)) {
            const constant = bodies.actionIn(definition, context);
            const root = legacyConstantValue(syntax, definition);
            if (id !== null || body !== null || constant === null || !constant.kind.same(actModuleConstant)
                || headers.declaredType(syntax, declaration).position !== constant.type.position
                || !sameTypeId(headers.typeAt(name), constant.type)) throw new Error("Invalid constant declaration");
            const annotation = legacyLocalType(syntax, definition);
            if (annotation !== null) checkAnnotation(bindings, headers, bodies, annotation, root.position, context, null, constant.type);
            const nested = checkOperations(syntax, bindings, headers, bodies, declaration, context, root.position, bindings.extent(declaration));
            if (unit.inventory === null) throw new Error("Missing initializer scopes");
            const ranges = bodies.scopes(unit.inventory);
            if (nested !== ranges.count() || ranges.declaration.position !== position) {
                throw new Error("Unconsumed initializer scope");
            }
            scopes += nested;
            continue;
        }
        if (legacyKind(syntax, definition).same(formTypeAlias)) {
            if (id !== null || body !== null || !bodies.hasHeader(definition, context, headerTypeAlias)) {
                throw new Error("Invalid alias context");
            }
            checkAnnotation(bindings, headers, bodies, legacyAliasTarget(syntax, definition), bindings.extent(declaration),
                context, null, headers.declaredType(syntax, declaration));
            continue;
        }
        const parent = bindings.parent(declaration);
        if (parent !== null) {
            for (let slot: uint32 = 0; slot < legacyNamePosition(syntax, definition); slot += 1) {
                const modifier = syntax.child(definition, slot);
                if (!bodies.hasHeader(modifier, context, modifierUse(legacyKind(syntax, modifier)))) throw new Error("Crossed member modifier");
            }
        }
        if (legacyKind(syntax, definition).same(formField)) {
            if (parent === null || !sameDeclarationId(bindings.instanceMember(parent, name), declaration)
                || body !== null || id !== null || !bodies.hasHeader(definition, context, headerField)
                || !sameTypeId(headers.typeAt(name), headers.declaredType(syntax, declaration))) throw new Error("Invalid field");
            checkAnnotation(bindings, headers, bodies, legacyFieldType(syntax, definition), bindings.extent(declaration),
                context, null, headers.declaredType(syntax, declaration));
            continue;
        }
        const constructor = legacyKind(syntax, definition).same(formConstructor);
        if (constructor && (parent === null || !sameDeclarationId(bindings.initializer(parent), declaration)
            || !headers.types().kind(headers.resultType(syntax, declaration)).same(kindVoid))) throw new Error("Invalid constructor");
        const form = legacyKind(syntax, definition);
        const key = legacyOperatorKey(syntax, definition);
        if (key !== null) {
            const base = syntax.child(key, 0);
            const slot = bindings.operatorMethod(declaration);
            const table = bindings.coreValue(bindings.value(base));
            if (parent === null || slot === null || !bindings.hasOperator(parent, slot)
                || table === null || !table.isOperatorTable() || table.id.position !== slot.table.position
                || !bodies.hasHeader(key, context, headerOperatorKey)
                || !bodies.hasHeader(base, context, headerOperatorBase)) throw new Error("Invalid operator key");
        } else if ((form.same(formRequirement) || form.same(formMethod) || form.same(formStaticMethod)) && (parent === null
            || !sameDeclarationId(form.same(formStaticMethod) ? bindings.staticMember(parent, name)
                : bindings.instanceMember(parent, name), declaration))) {
            throw new Error("Crossed method");
        }
        const receiver = legacyReceiver(syntax, definition);
        if (receiver !== null) {
            const binding = syntax.child(receiver, 0);
            const type = parent === null ? null : headers.typeAt(bindings.definition(parent));
            if (type === null || !bodies.hasHeader(receiver, context, headerReceiverParameter)
                || !bodies.hasHeader(binding, context, headerReceiverName) || !sameTypeId(headers.typeAt(binding), type)
                || !sameTypeId(headers.typeAt(receiver), type)) throw new Error("Wrong explicit receiver");
            checkAnnotation(bindings, headers, bodies, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), context, null, type);
        }
        const annotation = constructor ? null : legacyResult(syntax, definition);
        if (form.same(formExternalFunction)) {
            const contract = syntax.external(headers.external.selected(syntax, declaration));
            if (id !== null || body !== null || !bodies.hasHeader(definition, context, headerExternalFunction) || parent !== null
                || contract.start !== syntax.span(definition).start()
                || contract.parameterCount() !== legacyParameterCount(syntax, definition)) throw new Error("Invalid external binding");
            checkSignature(syntax, bindings, headers, bodies, declaration, context, annotation, bindings.extent(declaration));
            continue;
        }
        if (form.same(formRequirement)) {
            if (id !== null || body !== null || !bodies.hasHeader(definition, context, headerRequirement) || parent === null
                || !legacyKind(syntax, bindings.definition(parent)).same(formInterface)) throw new Error("Invalid requirement");
            checkSignature(syntax, bindings, headers, bodies, declaration, context, annotation, bindings.extent(declaration));
            continue;
        }
        const block = legacyBody(syntax, definition);
        const scope = bindings.blockScope(declaration);
        if (body === null || unit.inventory === null) throw new Error("Missing checked body");
        const ranges = bodies.scopes(unit.inventory);
        const exits = ranges.exits(scope);
        scopes += ranges.count();
        const template = legacyIsTemplate(syntax, position);
        const expectedRole = callableUse(form, template);
        if (!template) {
            if (id === null || id.position !== entries || bodies.contextOf(id).position !== context.position) {
                throw new Error("Missing entry or context");
            }
            entries += 1;
        } else {
            if (id !== null) throw new Error("Template is not a concrete entry");
            const width = bodies.width(context);
            for (let slot: uint32 = 1; slot < width; slot += 1) {
                const concrete = bodies.context(new Id<ContextDomain>(context.position + slot));
                if (concrete.specialization === null) throw new Error("Missing template specialization");
                const instance = bodies.instance(concrete.specialization);
                if (instance.declaration.position !== position || concrete.declaration.position !== position
                    || concrete.entry === null || concrete.entry.position !== entries || instance.entry().position !== entries
                    || bodies.contextOf(concrete.entry).position !== context.position + slot
                    || concrete.body === null || instance.signature.position !== concrete.body.callableType().position
                    || !headers.matchesBodyResult(syntax, declaration, instance.signature, concrete.body.resultType())
                    || headers.types().open(instance.signature) || concrete.inventory === null
                    || concrete.inventory.index() !== unit.inventory.index() || concrete.body.declaration().position !== position
                    || concrete.body.functionNode().position !== definition.position || concrete.body.body().position !== block.position) {
                    throw new Error("Unclosed template instance");
                }
                entries += 1;
            }
        }
        if (bindings.blockNode(scope).position !== block.position
            || (annotation !== null && headers.annotation(syntax, declaration).position !== annotation.position)
            || body.declaration().position !== position || body.functionNode().position !== definition.position
            || body.body().position !== block.position || ranges.declaration.position !== position || ranges.first().position !== scope.position
            || exits.block.position !== block.position
            || body.callableType().position !== headers.callableType(syntax, declaration).position
            || !headers.matchesBodyResult(syntax, declaration, headers.callableType(syntax, declaration), body.resultType())
            || !bodies.hasHeader(definition, context, expectedRole)
            || !bodies.hasHeader(block, context, headerBlock)) {
            throw new Error("Inconsistent checked entry");
        }
        const end = bindings.extent(declaration);
        const outer = checkExits(syntax, bindings, bodies, ranges, scope);
        const nested = checkOperations(syntax, bindings, headers, bodies, declaration, context, block.position + 1, end);
        if (outer + nested !== ranges.count()) throw new Error("Unconsumed body scope");
        checkSignature(syntax, bindings, headers, bodies, declaration, context, annotation, block.position);
    }
    if (scopes + syntax.fileCount() !== bindings.scopeCount() || entries !== bodies.count()) throw new Error("Unclosed module");
    if (selected === null) {
        if (roots.count() === 0) throw new Error("No library root");
        for (let position: uint32 = 0; position < roots.count(); position += 1) syntax.file(roots.at(position));
        const library = chooseRight<ApplicationEntry, Uint32Vector>(move(roots));
        return new CheckedProgram(new ProgramData(move(bindings), move(headers), move(bodies), move(library)));
    }
    const root = bodies.entryFor(selected);
    if (root === null) throw new Error("No published application entry");
    const file = syntax.file(roots.at(0));
    const name = file.findName("main");
    const family = roots.count() === 1 && name !== null ? bindings.exportedValue(name) : null;
    if (!is<Family>(family) || family.first.position !== selected.position) {
        throw new Error("Crossed application root");
    }
    const application = chooseLeft<ApplicationEntry, Uint32Vector>(new ApplicationEntry(file.position, root));
    return new CheckedProgram(new ProgramData(move(bindings), move(headers), move(bodies), move(application)));
}
