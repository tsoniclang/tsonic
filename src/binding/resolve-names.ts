import { legacyArgument, legacyArgumentCount, legacyArrowBody, legacyConstraintHead, legacyKind,
    legacyNameId, legacyParameter, legacyParameterCount, legacySpelling, legacyTypeArguments,
    legacyTypeParameters, legacyUngroup, formArrow, formBlock, formCall, formCatch, formClass,
    formConstructor, formConstructorName, formDecoratorName, formFor, formFunctionType, formGroupedType,
    formMember, formMethod, formOperatorBase, formOriginMap, formParameter, formThis, formTypeApplication,
    formTypeArguments, formTypeHead, formTypeName, formValueName } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeBinding } from "../diagnostics/dimensions.js";
import { issueBIND01, issueBIND02, issueOP01, issueSIG08, issueSIG10 } from "../diagnostics/codes.js";

import { coreModule } from "../names/standard.js";
import { typeRole } from "../model/core.js";
import { type DeclarationId, type DeclarationDomain } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { operatorKey } from "../syntax/operators.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { Error, type mut, type uint32 } from "../platform/core.js";
import { appendRow, replaceRow, rowAt, rowCount } from "../platform/list.js";
import { Family } from "./links.js";
import { LexicalNames } from "./locals.js";
import { InputSource, parameterInput, OperatorGroup, bindParameters } from "./binding-rows.js";
import type { Bindings } from "./scopes.js";

function bindOperator(bindings: mut<Bindings>, method: DeclarationId,
    base: NodeId, reports: mut<Reports>): boolean {
    const binding = bindings.moduleValue(base);
    const name = bindings.nameNode(method);
    const owner = bindings.parent(method);
    if (owner === null) throw new Error("Operator outside a class");
    if (binding === null) {
        bindings.missingValue(base, reports);
        return !reports.stopped();
    }
    const table = bindings.coreValue(binding);
    if (table === null || !table.isOperatorTable()) {
        const first = binding.firstSource();
        const original = first === null ? null : bindings.nameNode(first);
        return reports.report(Finding.plain(issueOP01,
            bindings.tree.span(base), original === null ? null : bindings.tree.span(original)));
    }
    const slot = operatorKey(legacySpelling(bindings.tree, name));
    if (slot === null) return reports.report(Finding.plain(issueOP01, bindings.tree.span(name), bindings.tree.span(base)));
    const next = rowCount(bindings.rows.operatorGroups);
    const known = bindings.rows.operators.insert(owner.position, slot.position, next);
    if (known === null) appendRow(bindings.rows.operatorGroups, new OperatorGroup(table.id.position, slot, Family.single(method)));
    else {
        const extended = bindings.rows.heads.extend(rowAt(bindings.rows.operatorGroups, known).family, method, bindings.tree.definitionCount());
        replaceRow(bindings.rows.operatorGroups, known, new OperatorGroup(table.id.position, slot, extended));
    }
    bindings.rows.operatorMethods.insert(method.position, 0, known ?? next);
    return true;
}

function bindInput(bindings: mut<Bindings>, locals: LexicalNames,
    owner: DeclarationId, site: NodeId, binder: NodeId | null): void {
    if (!legacyKind(bindings.tree, site).same(formTypeName) || bindings.wildcardOwner(site) !== null) return;
    if (binder !== null && bindings.tree.childCount(binder) !== 2) return;
    const name = legacyNameId(bindings.tree, site);
    const local = locals.resolve(name.position);
    const slot = bindings.signaturePosition(owner, name);
    let source: InputSource;
    if (local !== 0) source = InputSource.fromLocal(new Id<Node>(local - 1));
    else if (slot !== null) source = parameterInput;
    else {
        const variable = bindings.variable(owner.position, name);
        if (variable !== null) {
            const binding = bindings.rows.heads.sourceType(variable);
            if (bindings.tree.childCount(binding.site) === 2 && legacyConstraintHead(bindings.tree, bindings.tree.child(binding.site, 1)).position >= bindings.rows.resolutions.count()) return;
            if (bindings.staticParameter(owner, name) !== null) return;
        }
        const value = bindings.moduleValue(site);
        const constant = value === null ? null : value.constant();
        if (constant === null) return;
        source = InputSource.fromConstant(constant);
    }
    if (binder !== null) bindings.rows.inputBinders.insert(site.position, 0, binder.position);
    bindings.rows.inputs.insert(site.position, 0, rowCount(bindings.rows.sources));
    appendRow(bindings.rows.sources, source);
}

function bindExtent(bindings: mut<Bindings>, locals: LexicalNames,
    owner: DeclarationId, list: NodeId): void {
    const site = bindings.tree.child(list, bindings.tree.childCount(list) - 1);
    bindings.rows.inputBinders.insert(site.position, 1, 0);
    bindInput(bindings, locals, owner, site, null);
}

function bindInputs(bindings: mut<Bindings>, locals: LexicalNames,
    owner: DeclarationId, list: NodeId, parameters: NodeId | null): void {
    const offset: uint32 = parameters === null ? 0 : 1;
    if (parameters !== null && bindings.tree.childCount(list) !== bindings.tree.childCount(parameters) + offset) return;
    for (let index: uint32 = offset; index < bindings.tree.childCount(list); index += 1) {
        const binder = parameters === null ? null : bindings.tree.child(parameters, index - offset);
        const site = bindings.tree.child(list, index);
        bindInput(bindings, locals, owner, site, binder);
    }
}

export function resolveNames(bindings: mut<Bindings>, reports: mut<Reports>): boolean {
    let locals = new LexicalNames(bindings.tree.nameCount());
    let arrows = new IdList<Node>();
    let pendingArrow: NodeId | null = null;
    let inlineCall: NodeId | null = null;
    let pendingCatch: NodeId | null = null;
    let pendingCall: NodeId | null = null;
    let patternCall: NodeId | null = null;
    let patternEnd: uint32 = 0;
    let missing = new IdList<Node>();
    let next: uint32 = 0;
    for (let position: uint32 = 0; position < bindings.tree.count(); position += 1) {
        const node = new Id<Node>(position);
        const kind = legacyKind(bindings.tree, node);
        if (next < bindings.tree.definitionCount() && bindings.tree.definition(next).position === position) {
            const list = legacyTypeParameters(bindings.tree, node);
            if (list !== null && !bindParameters(bindings.tree, bindings.rows, new Id<DeclarationDomain>(next), list, reports)) return false;
            next += 1;
        }
        locals.leave(position);
        while (arrows.count() !== 0 && bindings.tree.subtreeEnd(arrows.at(arrows.count() - 1)) <= position) arrows.pop();
        const arrow = pendingArrow !== null && legacyArrowBody(bindings.tree, pendingArrow).position === position ? pendingArrow : null;
        if (arrow !== null) {
            if (!locals.enter(bindings.tree, bindings.declarationAt(next - 1), arrow, bindings, reports, arrow)) return false;
            arrows.append(arrow);
            pendingArrow = null;
        }
        if (kind.same(formCall) && legacyArgumentCount(bindings.tree, node) === 1 && legacyTypeArguments(bindings.tree, node) === null
            && legacyKind(bindings.tree, legacyUngroup(bindings.tree, bindings.tree.child(node, 0))).same(formValueName)
            && legacyKind(bindings.tree, legacyUngroup(bindings.tree, legacyArgument(bindings.tree, node, 0))).same(formArrow)) inlineCall = node;
        if (kind.same(formArrow)) {
            const target = inlineCall === null ? null : bindings.coreValue(bindings.callTarget(bindings.declarationAt(next - 1), inlineCall));
            if (target === null || !target.isUnsafeOperation() || legacyParameterCount(bindings.tree, node) !== 0) pendingArrow = node;
            inlineCall = null;
        }
        if (kind.same(formCatch)) pendingCatch = node;
        if (kind.same(formBlock) || kind.same(formFor)) {
            const owner = bindings.declarationAt(next - 1);
            if (pendingCatch !== null && !locals.enter(bindings.tree, owner, pendingCatch, bindings, reports, pendingCatch)) return false;
            if (!locals.enter(bindings.tree, owner, node, bindings, reports, arrow ?? pendingCatch ?? node)) return false;
            pendingCatch = null;
            bindings.rows.resolutions.append(bindings.tree.fileCount() + bindings.rows.blocks.count());
            bindings.rows.owners.append(next - 1);
            bindings.rows.blocks.append(position);
            continue;
        }
        if (kind.same(formOriginMap) && !bindings.originTerm(node)) {
            if (!reports.report(Finding.plain(issueSIG08, bindings.tree.span(node), null))) return false;
            const end = bindings.tree.subtreeEnd(node);
            if (!reports.admitWork(chargeBinding, end - position, bindings.tree.span(node))) return false;
            for (let term = position; term < end; term += 1) bindings.rows.originTerms.insert(term, 0, position);
        }
        if (bindings.originTerm(node)) {
            bindings.rows.resolutions.append(0);
            continue;
        }
        if (kind.same(formThis) && arrows.count() !== 0) {
            const definition = bindings.tree.definition(next - 1);
            if ((legacyKind(bindings.tree, definition).same(formMethod) || legacyKind(bindings.tree, definition).same(formConstructor))
                && !bindings.rows.captures.record(bindings.tree, arrows, node, definition, reports)) return false;
        }
        if (kind.same(formParameter)) {
            const owner = bindings.declarationAt(next - 1);
            const name = bindings.tree.child(node, 0);
            const binder = bindings.staticParameter(owner, legacyNameId(bindings.tree, name));
            if (binder !== null && binder.owner.position === owner.position
                && !reports.report(Finding.plain(issueBIND01,
                    bindings.tree.span(name), bindings.tree.span(bindings.tree.child(binder.site, 0))))) return false;
        }
        if (kind.same(formOperatorBase)) {
            const method = bindings.declarationAt(next - 1);
            if (!bindOperator(bindings, method, node, reports)) return false;
        }
        if (kind.same(formDecoratorName)) {
            const binding = bindings.moduleValue(node);
            const value = bindings.coreValue(binding);
            const name = legacyNameId(bindings.tree, node);
            const target = legacyKind(bindings.tree, bindings.tree.definition(next - 1));
            if (value !== null && ((value.isReferenceDecorator() && target.same(formClass))
                || ((value.isDropDecorator() || value.isFinishDecorator()) && target.same(formMethod)))) {
                bindings.rows.decorators.insert(next - 1, 0, value.id.position);
            } else if (!bindings.broken(name, false)) {
                const first = binding === null ? null : binding.firstSource();
                const origin = first !== null ? bindings.nameNode(first)
                    : binding !== null && binding.absence() ? null : bindings.symbols.importedType(name);
                if (!reports.report(Finding.invalidDecorator(bindings.tree.span(node), legacySpelling(bindings.tree, node),
                    origin === null ? null : bindings.tree.span(origin)))) return false;
            }
        }
        if (kind.same(formCall) && legacyTypeArguments(bindings.tree, node) !== null) {
            const head = legacyUngroup(bindings.tree, bindings.tree.child(node, 0));
            if (legacyKind(bindings.tree, head).same(formValueName) || (legacyKind(bindings.tree, head).same(formMember)
                && legacyKind(bindings.tree, legacyUngroup(bindings.tree, bindings.tree.child(head, 0))).same(formValueName))) pendingCall = node;
        }
        let factory = false;
        if (kind.same(formTypeArguments) && pendingCall !== null) {
            const owner = bindings.declarationAt(next - 1);
            const binding = bindings.callTarget(owner, pendingCall);
            const value = bindings.coreValue(binding);
            if (value !== null && value.isPatternOperation()) {
                patternCall = pendingCall;
                patternEnd = bindings.tree.subtreeEnd(node);
            }
            factory = binding === null && bindings.tree.childCount(node) === 1 && bindings.finFactory(owner, pendingCall) !== null;
            pendingCall = null;
        }
        if (kind.same(formTypeArguments) && position >= patternEnd) {
            const owner = bindings.declarationAt(next - 1);
            if (factory) bindExtent(bindings, locals, owner, node);
            else bindInputs(bindings, locals, owner, node, null);
        }
        if (position < patternEnd && patternCall !== null) {
            if (kind.same(formTypeApplication)) {
                for (let slot: uint32 = 1; slot < bindings.tree.childCount(node); slot += 1) {
                    let argument = bindings.tree.child(node, slot);
                    while (legacyKind(bindings.tree, argument).same(formGroupedType)) argument = bindings.tree.child(argument, 0);
                    if (legacyKind(bindings.tree, argument).same(formTypeName) && legacySpelling(bindings.tree, argument) === "_") {
                        bindings.rows.wildcards.insert(argument.position, 0, patternCall.position);
                    }
                }
            } else if ((kind.same(formTypeName) || kind.same(formTypeHead)) && legacySpelling(bindings.tree, node) === "_") {
                if (bindings.wildcardOwner(node) === null && !reports.report(Finding.plain(issueSIG10,
                    bindings.tree.span(node), null))) return false;
                bindings.rows.resolutions.append(0);
                continue;
            }
        }
        if (kind.same(formTypeName) || kind.same(formTypeHead)) {
            const name = legacyNameId(bindings.tree, node);
            const declaration = next - 1;
            let target = bindings.variable(declaration, name) ?? bindings.symbols.type(bindings.rows.heads, name);
            if (target === 0 && !bindings.symbols.broken(name, false) && bindings.core().prelude) {
                const core = typeRole(bindings.core().lookup(coreModule, legacySpelling(bindings.tree, node)));
                if (core !== null) target = core.id.position + 1;
            }
            bindings.rows.resolutions.append(target);
            if (target === 0 && !bindings.symbols.broken(name, false)) {
                if (bindings.rows.inputBinders.lookup(position, 0) !== null) missing.append(node);
                else if (bindings.inputSource(node) === null && !reports.report(Finding.named(issueBIND02, bindings.tree.span(node),
                    legacySpelling(bindings.tree, node), null))) return false;
            }
            if (kind.same(formTypeHead) && target !== 0 && position > 0) {
                const application = new Id<Node>(position - 1);
                const role = bindings.rows.heads.coreType(target);
                if (!legacyKind(bindings.tree, application).same(formTypeApplication)) continue;
                if (role !== null && (role.isBorrowAccess() || role.isMutableAccess()
                    || role.isOriginContract()) && bindings.tree.childCount(application) >= 3) {
                    const first = bindings.tree.child(application, 2).position;
                    const end = bindings.tree.subtreeEnd(application);
                    if (!reports.admitWork(chargeBinding, end - first, bindings.tree.span(application))) return false;
                    for (let term = first; term < end; term += 1) bindings.rows.originTerms.insert(term, 0, application.position);
                }
                const source = bindings.rows.heads.sourceAt(target);
                if (source !== null && source.position === null) {
                    const parameters = legacyTypeParameters(bindings.tree, source.site);
                    if (parameters !== null) {
                        const owner = bindings.declarationAt(declaration);
                        bindInputs(bindings, locals, owner, application, parameters);
                    }
                } else if (role !== null && role.isCollection()
                    && bindings.tree.childCount(application) === role.arity() + 1) {
                    const owner = bindings.declarationAt(declaration);
                    bindExtent(bindings, locals, owner, application);
                }
            }
        } else if (kind.same(formValueName) || kind.same(formConstructorName)) {
            bindings.rows.resolutions.append(locals.resolve(legacyNameId(bindings.tree, node).position));
            if (kind.same(formValueName) && arrows.count() !== 0) {
                const owner = bindings.declarationAt(next - 1);
                const value = bindings.expressionValue(owner, node);
                if (value !== null) {
                    const slot = value.slot();
                    const root = slot === null ? value.local() : legacyParameter(bindings.tree, bindings.definition(owner), slot);
                    if (root !== null && !bindings.rows.captures.record(bindings.tree, arrows, node, root, reports)) return false;
                }
            }
            if (kind.same(formConstructorName)) {
                const owner = bindings.declarationAt(next - 1);
                const binding = bindings.expressionValue(owner, node);
                const declared = binding === null ? null : binding.classOwner();
                const role = bindings.coreValue(binding);
                if (declared !== null) {
                    const parameters = legacyTypeParameters(bindings.tree, bindings.definition(declared));
                    if (parameters !== null) bindInputs(bindings, locals, owner, new Id<Node>(position - 1), parameters);
                } else if (role !== null && role.isCollection()) {
                    const application = new Id<Node>(position - 1);
                    if (bindings.tree.childCount(application) === role.arity() + 1) {
                        bindExtent(bindings, locals, owner, application);
                    }
                }
            }
        } else {
            bindings.rows.resolutions.append(0);
        }
        if (!kind.same(formArrow) && !kind.callable() && !kind.same(formConstructor) && !kind.same(formFunctionType)) continue;
        for (let slot: uint32 = 0; slot < legacyParameterCount(bindings.tree, node); slot += 1) {
            const binding = bindings.tree.child(legacyParameter(bindings.tree, node, slot), 0);
            const previous = bindings.rows.parameters.insert(position, legacyNameId(bindings.tree, binding).position, slot);
            if (previous !== null && !kind.same(formArrow)) {
                const first = bindings.tree.child(legacyParameter(bindings.tree, node, previous), 0);
                if (!reports.report(Finding.plain(issueBIND01, bindings.tree.span(binding), bindings.tree.span(first)))) return false;
            }
        }
    }
    for (let index: uint32 = 0; index < missing.count(); index += 1) {
        const node = missing.at(index);
        if (bindings.staticInput(node) === null && !reports.report(Finding.named(issueBIND02, bindings.tree.span(node),
            legacySpelling(bindings.tree, node), null))) return false;
    }
    return true;
}
