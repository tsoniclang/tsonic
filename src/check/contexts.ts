import { chargeConformance, chargeRelation, chargeSpecialization } from "../model/charges.js";
import { kindInterface, kindNominal, kindUnion, kindVariable } from "../model/type-kinds.js";
import { actArrowParameter, actArrowParameterName, actAwait, actClosure, actCoalesce, actComptime, actConditional,
    actConditionalParameterWrite, actConstantRead, actExternalCall, actFieldCopy, actFieldRead, actGroup,
    actIndexCopy, actIndexRead, actInitializeParameter, actLocalCopy, actLocalRead, actMethodCall, actParameterCopy,
    actParameterPlace, actParameterRead, actPayloadCopy, actPayloadRead, actReceiver, actReceiverCopy,
    actReplaceParameter, actSourceCall, actUnsafe, actValueCall, actYield } from "./action-kinds.js";
import { formArrow, formBindingName, formBlock, formClass, formCoalesce, formConditional, formConst,
    formConstructorTarget, formDecorator, formExternalFunction, formField, formFor, formGroupedExpression,
    formInterface, formLet, formMagnitude, formNegativeArgument, formRequirement, formSignatureInput, formTypeAlias,
    formTypeArguments, formTypeHead, formTypeName, formUninitializedLet } from "../syntax/forms.js";
import { type HeaderUse, callableUse, modifierUse, headerAnnotation, headerArityLiteral, headerBlock, headerClass,
    headerConstraintApplication, headerConstructorBound, headerDecoratorName, headerDefiningName,
    headerExternalFunction, headerField, headerImplements, headerInterface, headerMagnitude, headerOperatorBase,
    headerOperatorKey, headerOriginTerm, headerParameter, headerParameterName, headerReceiverName,
    headerReceiverParameter, headerRequirement, headerSignatureInput, headerSignatureName, headerStaticArgument,
    headerStaticBound, headerTypeAlias, headerTypeArguments, headerTypeHead, headerTypeName, headerTypeParameter,
    headerTypeParameterName, headerTypeParameters } from "./header-uses.js";
import { type ExitReason, exitNormal } from "./control.js";
import { DeclarationList, NodeList } from "../model/id-lists.js";
import { type ResultMode } from "../types/origins.js";
import { ownedPassing, readPassing, TypeList, type Types } from "../types/formation.js";
import { accepts } from "../types/relations.js";
import { InterfaceSupply, type Interfaces } from "./interfaces.js";
import { Continuations } from "./continuations.js";
import { Retention } from "./retention.js";
import { Releases, type ReleaseSlot } from "./release.js";
import type { Capture, CapturePlan } from "./environment.js";
import type { Bindings, InputSource } from "../binding/scopes.js";
import type { Reports } from "../model/issues.js";
import type { Initialization } from "./initialization.js";
import { Replacements } from "./receiver.js";
import { AggregateTable, type ConstantValue } from "../types/value.js";
import { FailureChecks } from "./failures.js";
import { editLast } from "../platform/stack.js";
import { Preparation } from "./preparation.js";
import { Instances, type Instance, type Destination } from "./instances.js";
import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId, instanceKey, type InstanceId } from "../model/ids.js";
import { move, Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { PairIndex } from "../platform/pair-index.js";
import { appendRow, createList, editRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import type { Headers } from "../signatures/headers.js";
import { Substitutions } from "../types/substitution.js";
import type { Syntax } from "../syntax/tree.js";
import { Action, Actions, evaluation } from "./operations.js";

function copiedInput(ops: mut<Actions>, read: Action): Action {
    if (read.kind.same(actConstantRead)) {
        ops.constantRead.edit(read).owned = true;
        return read;
    }
    if (read.kind.same(actLocalRead)) return new Action(actLocalCopy, read.type, read.position);
    if (read.kind.same(actPayloadRead)) return new Action(actPayloadCopy, read.type, read.position);
    if (read.kind.same(actIndexRead)) return new Action(actIndexCopy, read.type, read.position);
    if (read.kind.same(actFieldRead)) return new Action(actFieldCopy, read.type, read.position);
    if (read.kind.same(actParameterRead)) return new Action(actParameterCopy, read.type, read.position);
    if (read.kind.same(actReceiver)) return evaluation(actReceiverCopy, read.type);
    throw new Error("Expected a place read");
}

class Sites {
    private headers: List<HeaderUse | null>;
    private details: Uint32Vector;
    private actions: List<Action>;
    private payloads: PairIndex | null;

    constructor(nodes: uint32) {
        this.headers = createList<HeaderUse | null>();
        this.actions = createList<Action>();
        this.payloads = null;
        this.details = new Uint32Vector(nodes);
    }

    add(this: mut<Sites>, header: HeaderUse | null, slot: uint32 | null): void {
        appendRow(this.headers, header);
        this.details.append(slot === null ? 0 : slot + 1);
    }

    discard(this: mut<Sites>, index: uint32): void {
        if (this.details.at(index) !== rowCount(this.actions)) throw new Error("Crossed body decision");
        this.details.replace(index, 0);
        popRow(this.actions);
    }

    decide(this: mut<Sites>, node: NodeId, action: owned<Action>): void {
        const index = node.index();
        if (rowAt(this.headers, index) !== null || this.details.at(index) !== 0) throw new Error("Unexpected body decision");
        appendRow(this.actions, action);
        this.details.replace(index, rowCount(this.actions));
    }

    action(node: owned<NodeId>): Action | null {
        const index = node.index();
        if (rowAt(this.headers, index) !== null) return null;
        const slot = this.details.at(index);
        return slot === 0 ? null : rowAt(this.actions, slot - 1);
    }

    private position(node: NodeId): uint32 {
        const slot = this.details.at(node.index());
        if (slot === 0 || rowAt(this.headers, node.index()) !== null) throw new Error("Missing body decision");
        return slot - 1;
    }

    decision(node: owned<NodeId>): Action { return rowAt(this.actions, this.position(node)); }

    publish(ops: mut<Actions>, continuations: mut<Continuations>): void {
        const count = continuations.mark();
        if (count === 0) return;
        let seen = new PairIndex();
        for (let index: uint32 = 0; index < count; index += 1) {
            const item = continuations.at(index);
            if (seen.insert(item.cut.index(), item.source.index(), 0) !== null) continue;
            let operation = this.decision(item.cut);
            if (!operation.kind.same(actAwait) && !operation.kind.same(actYield)) throw new Error("Missing suspension");
            ops.suspension.edit(operation).keep(item);
        }
        continuations.rewind(0);
    }

    settleIndex(ops: mut<Actions>, node: NodeId, index: uint32): void {
        let action = this.decision(node);
        if ((!action.kind.same(actIndexRead) && !action.kind.same(actIndexCopy)) || ops.index.get(action).place !== null || !ops.index.get(action).dynamic()) {
            throw new Error("Invalid module index settlement");
        }
        ops.index.edit(action).index = index;
    }

    actionType(node: NodeId): TypeId | null {
        const action = this.action(node);
        return action === null ? null : action.type;
    }

    parameterAt(ops: Actions, node: NodeId): uint32 | null {
        if (rowAt(this.headers, node.index()) === null) {
            const action = this.action(node);
            if (action === null || (!action.kind.same(actArrowParameter) && !action.kind.same(actArrowParameterName)
                && !action.kind.same(actParameterRead) && !action.kind.same(actParameterCopy)
                && !action.kind.same(actParameterPlace) && !action.kind.same(actInitializeParameter)
                && !action.kind.same(actConditionalParameterWrite) && !action.kind.same(actReplaceParameter))) return null;
            return ops.parameterOf(action);
        }
        const slot = this.details.at(node.index());
        return slot === 0 ? null : slot - 1;
    }

    copyInput(this: mut<Sites>, ops: mut<Actions>, node: NodeId): void {
        const slot = this.position(node);
        const replacement = copiedInput(ops, rowAt(this.actions, slot));
        replaceRow<Action>(this.actions, slot, replacement);
    }

    takePayload(this: mut<Sites>, argument: NodeId): void {
        if (this.payloads === null) this.payloads = new PairIndex();
        if (this.payloads.insert(argument.index(), 0, 0) !== null) throw new Error("Repeated payload grant");
    }

    takesPayload(argument: NodeId): boolean {
        return this.payloads !== null && this.payloads.lookup(argument.index(), 0) !== null;
    }

    header(node: NodeId): HeaderUse | null { return rowAt(this.headers, node.index()); }
}

export class Completion implements ImplicitlyCopyable {
    readonly kind: ExitReason;
    readonly source: NodeId;

    readonly obligation: NodeId | null;

    constructor(kind: ExitReason, source: NodeId, obligation: NodeId | null) {
        this.obligation = obligation;
        this.kind = kind;
        this.source = source;
    }
}

export class ExitStreamId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }

    index(): uint32 { return this.position; }
}

export class ScopeExits {
    readonly block: NodeId;
    readonly first: uint32;
    readonly after: uint32;
    readonly normal: boolean;
    readonly stream: ExitStreamId;
    private readonly cleanups: NodeList | null;

    constructor(block: NodeId, first: uint32, after: uint32, stream: ExitStreamId, normal: boolean, cleanups: owned<NodeList | null>) {
        if (first > after) throw new Error("Inverted scope exit range");
        this.cleanups = move(cleanups);
        this.block = block;
        this.first = first;
        this.after = after;
        this.normal = normal;
        this.stream = stream;
    }

    cleanup(): borrow<NodeList | null> { return this.cleanups; }

    cleanupCount(instances: Instances, id: InstanceId | null): uint32 {
        if (id !== null) {
            const instance = instances.request(id);
            const index = instance.orderIndex(this.block);
            if (index !== null) return instance.orderAt(index).count();
        }
        return this.cleanups === null ? 0 : this.cleanups.count();
    }

    cleanupSource(instances: Instances, id: InstanceId | null, position: uint32): NodeId | null {
        if (id !== null) {
            const instance = instances.request(id);
            const index = instance.orderIndex(this.block);
            if (index !== null) {
                const order = instance.orderAt(index);
                return position === order.count() ? null : order.at(position);
            }
        }
        if (this.cleanups === null || position === this.cleanups.count()) return null;
        return this.cleanups.at(position);
    }

    exitCount(): uint32 {
        const count = this.after - this.first;
        return this.normal ? count + 1 : count;
    }
}

export class CheckedScopes {
    readonly declaration: DeclarationId;
    private readonly firstScope: ScopeId | null;
    private ranges: List<ScopeExits | null>;
    private streams: List<List<Completion>>;
    private releases: List<ReleaseSlot> | null;
    private bySite: PairIndex | null;

    constructor(declaration: DeclarationId, first: ScopeId | null) {
        this.ranges = createList<ScopeExits | null>();
        this.streams = createList<List<Completion>>();
        this.releases = null;
        this.bySite = null;
        this.declaration = declaration;
        this.firstScope = first;
    }

    first(): ScopeId {
        if (this.firstScope === null) throw new Error("No lexical scope");
        return this.firstScope;
    }

    recordRelease(this: mut<CheckedScopes>, slot: ReleaseSlot): void {
        if (this.releases === null) this.releases = createList<ReleaseSlot>();
        if (this.bySite === null) this.bySite = new PairIndex();
        if (this.bySite.insert(slot.source.index(), 0, rowCount(this.releases)) !== null) throw new Error("Duplicate release site");
        appendRow(this.releases, slot);
    }

    releaseAtSource(site: NodeId): ReleaseSlot | null {
        const index = this.bySite === null ? null : this.bySite.lookup(site.index(), 0);
        return index === null ? null : this.releaseAt(index);
    }

    releaseCount(): uint32 { return this.releases === null ? 0 : rowCount(this.releases); }

    releaseAt(index: uint32): ReleaseSlot {
        if (this.releases === null || !isUint32(index) || index >= rowCount(this.releases)) invalidRange("Invalid release");
        return rowAt(this.releases, index);
    }

    count(): uint32 { return rowCount(this.ranges); }

    projectOrders(instance: mut<Instance>, syntax: Syntax, reports: mut<Reports>): boolean {
        const where = syntax.span(syntax.definition(this.declaration.index()));
        if (!reports.admitWork(chargeSpecialization, rowCount(this.ranges), where)) return false;
        for (let index: uint32 = 0; index < rowCount(this.ranges); index += 1) {
            const exits = rowAt(this.ranges, index);
            if (exits === null) continue;
            const slots = exits.cleanup();
            if (slots === null) continue;
            if (!reports.admitWork(chargeSpecialization, slots.count(), syntax.span(exits.block))) return false;
            instance.projectOrder(exits.block, slots);
        }
        return true;
    }

    openStream(this: mut<CheckedScopes>): ExitStreamId {
        const stream = new ExitStreamId(rowCount(this.streams));
        appendRow(this.streams, createList<Completion>());
        return stream;
    }

    streamCount(): uint32 { return rowCount(this.streams); }

    restart(this: mut<CheckedScopes>, loop: ExitStreamId, mark: uint32): void {
        if (loop.index() >= mark || mark > rowCount(this.streams)) throw new Error("Crossed loop stream");
        while (rowCount(this.streams) > mark) popRow(this.streams);
        replaceRow(this.streams, loop.index(), createList<Completion>());
    }

    record(this: mut<CheckedScopes>, stream: ExitStreamId, exit: Completion): void {
        appendRow(editRow(this.streams, stream.index()), exit);
    }

    terminalCount(stream: ExitStreamId): uint32 { return rowCount(rowAt(this.streams, stream.index())); }

    terminal(stream: ExitStreamId, position: uint32): Completion {
        return rowAt(rowAt(this.streams, stream.index()), position);
    }

    exit(range: ScopeExits, position: uint32): Completion {
        if (!isUint32(position) || position >= range.exitCount()) invalidRange("Invalid exit");
        const index = range.first + position;
        return index === range.after ? new Completion(exitNormal, range.block, null) : this.terminal(range.stream, index);
    }

    store(this: mut<CheckedScopes>, scope: ScopeId, block: NodeId, first: uint32, stream: ExitStreamId,
        normal: boolean, cleanups: owned<NodeList | null>): void {
        if (scope.index() < this.first().index()) throw new Error("Scope before declaration");
        const slot = scope.index() - this.first().index();
        while (rowCount(this.ranges) <= slot) appendRow<ScopeExits | null>(this.ranges, null);
        if (rowAt(this.ranges, slot) !== null) throw new Error("Repeated scope completion");
        const after = this.terminalCount(stream);
        replaceRow<ScopeExits | null>(this.ranges, slot, new ScopeExits(block, first, after, stream, normal, move(cleanups)));
    }

    rewind(this: mut<CheckedScopes>, syntax: Syntax, bindings: Bindings, loop: NodeId, releases: uint32): void {
        while (this.releases !== null && rowCount(this.releases) > releases) {
            if (this.bySite === null) throw new Error("Missing release index");
            this.bySite.pop();
            popRow(this.releases);
        }
        const start = syntax.loopTest(loop) ?? syntax.loopStep(loop) ?? syntax.loopBody(loop);
        const end = syntax.subtreeEnd(loop);
        for (let position = start.index(); position < end; position += 1) {
            const node = new NodeId(position);
            const kind = syntax.kind(node);
            if (!kind.same(formBlock) && !kind.same(formFor)) continue;
            const slot = bindings.scopeOf(node).index() - this.first().index();
            if (slot < rowCount(this.ranges)) replaceRow<ScopeExits | null>(this.ranges, slot, null);
        }
    }

    exitPosition(scope: ScopeId): uint32 | null {
        if (this.firstScope === null || scope.index() < this.firstScope.index()) return null;
        const slot = scope.index() - this.firstScope.index();
        return slot < rowCount(this.ranges) && rowAt(this.ranges, slot) !== null ? slot : null;
    }

    rangeAt(position: owned<uint32>): borrow<ScopeExits> {
        const range = rowAt(this.ranges, position);
        if (range === null) throw new Error("Missing scope exits");
        return range;
    }

    exits(scope: owned<ScopeId>): borrow<ScopeExits> {
        const position = this.exitPosition(scope);
        if (position === null) throw new Error("Missing scope");
        return this.rangeAt(position);
    }
}

export class CheckedBody implements ImplicitlyCopyable {
    private readonly owner: DeclarationId;
    private readonly site: NodeId;
    private readonly block: NodeId;
    private readonly signature: TypeId;
    private readonly result: TypeId;

    constructor(owner: DeclarationId, site: NodeId, block: NodeId, callable: TypeId, result: TypeId) {
        this.owner = owner;
        this.site = site;
        this.block = block;
        this.signature = callable;
        this.result = result;
    }

    declaration(): DeclarationId { return this.owner; }
    functionNode(): NodeId { return this.site; }
    body(): NodeId { return this.block; }
    callableType(): TypeId { return this.signature; }
    resultType(): TypeId { return this.result; }

    specialize(instance: Instance): CheckedBody {
        return new CheckedBody(this.owner, this.site, this.block, instance.signature, instance.bodyResult);
    }
}

export class ScopeTableId implements ImplicitlyCopyable {
    private readonly position: uint32 | null;

    constructor(position: uint32 | null) {
        this.position = position;
    }

    current(): boolean { return this.position === null; }

    index(): uint32 {
        if (this.position === null) throw new Error("Unpublished scope inventory");
        return this.position;
    }
}

const currentInventory = new ScopeTableId(null);

class Definition implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly body: CheckedBody | null;
    readonly executable: boolean;
    readonly inventory: ScopeTableId | null;

    constructor(syntax: Syntax, declaration: DeclarationId, body: CheckedBody | null, inventory: ScopeTableId | null) {
        this.declaration = declaration;
        this.body = body;
        this.inventory = inventory;
        this.executable = body !== null && !syntax.isTemplate(declaration.index());
    }
}

export class CheckedContext implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly entry: EntryId | null;
    readonly specialization: InstanceId | null;
    readonly body: CheckedBody | null;
    readonly inventory: ScopeTableId | null;

    constructor(definition: Definition, body: CheckedBody | null, entry: EntryId | null, specialization: InstanceId | null) {
        this.inventory = definition.inventory;
        this.specialization = specialization;
        this.declaration = definition.declaration;
        this.body = body;
        this.entry = entry;
    }
}

export class Bodies {
    readonly ops: Actions;
    readonly constants: AggregateTable;
    private readonly entries: Uint32Vector;
    private readonly contexts: List<CheckedContext | null>;
    private readonly inventories: List<CheckedScopes>;
    private readonly declarations: Uint32Vector;
    private readonly sites: Sites;
    private readonly offsets: Uint32Vector;
    private readonly instances: Instances;
    private readonly independent: PairIndex;

    constructor(ops: owned<Actions>, entries: owned<Uint32Vector>, contexts: owned<List<CheckedContext | null>>, declarations: owned<Uint32Vector>,
        sites: owned<Sites>, offsets: owned<Uint32Vector>, instances: owned<Instances>, independent: owned<PairIndex>,
        inventories: owned<List<CheckedScopes>>, constants: owned<AggregateTable>) {
        this.ops = move(ops);
        this.constants = move(constants);
        this.inventories = move(inventories);
        this.independent = move(independent);
        this.offsets = move(offsets);
        this.instances = move(instances);
        this.entries = move(entries);
        this.contexts = move(contexts);
        this.declarations = move(declarations);
        this.sites = move(sites);
    }

    count(): uint32 { return this.entries.count(); }
    entry(id: EntryId): CheckedBody {
        const body = this.context(this.contextOf(id)).body;
        if (body === null) throw new Error("Missing executable body");
        return body;
    }

    cleanupCount(id: ScopeTableId, slot: uint32, instance: InstanceId | null): uint32 {
        return this.scopes(id).rangeAt(slot).cleanupCount(this.instances, instance);
    }

    cleanupSource(id: ScopeTableId, slot: uint32, instance: InstanceId | null, index: uint32): NodeId {
        const source = this.scopes(id).rangeAt(slot).cleanupSource(this.instances, instance, index);
        if (source === null) invalidRange("Invalid cleanup");
        return source;
    }

    contextRelease(context: CheckedContext, site: NodeId): ReleaseSlot | null {
        const inventory = context.inventory;
        return inventory === null ? null : this.releaseAt(inventory, site, context.specialization);
    }

    releaseAt(id: ScopeTableId, site: NodeId, instance: InstanceId | null): ReleaseSlot | null {
        return this.instances.release(instance, this.scopes(id).releaseAtSource(site));
    }

    instanceCount(): uint32 { return this.instances.count(); }

    instance(id: owned<InstanceId>): borrow<Instance> { return this.instances.request(id); }

    projectType(types: Types, id: InstanceId | null, template: TypeId): TypeId {
        return id === null ? template : this.instance(id).type(types, template);
    }

    contextCount(): uint32 { return rowCount(this.contexts); }

    context(id: ContextId): CheckedContext {
        const row = rowAt(this.contexts, id.index());
        if (row === null) throw new Error("Unresolved context");
        return row;
    }

    scopes(id: owned<ScopeTableId>): borrow<CheckedScopes> {
        return rowAt(this.inventories, id.index());
    }

    contextOf(entry: EntryId): ContextId {
        return new ContextId(this.entries.at(entry.index()));
    }

    requiresIndependent(node: NodeId): boolean { return this.independent.lookup(node.index(), 0) !== null; }

    entryFor(declaration: DeclarationId): EntryId | null {
        const context = rowAt(this.contexts, this.offsets.at(declaration.index()));
        return context === null ? null : context.entry;
    }

    instanceEntry(declaration: DeclarationId, key: uint32): EntryId | null {
        const instance = this.instances.find(declaration, key);
        return instance === null ? null : this.instances.request(instance).entry();
    }

    interfaces(): borrow<Interfaces> { return this.instances.interfaces; }

    targetEntry(target: Destination): EntryId {
        if (target.specialization !== null) {
            const instance = this.instance(target.specialization);
            if (instance.declaration.index() !== target.declaration.index()) throw new Error("Crossed destination");
            return instance.entry();
        }
        const entry = this.entryFor(target.declaration);
        if (entry === null) throw new Error("Unpublished destination");
        return entry;
    }

    selectedEntry(node: NodeId, owner: CheckedContext, declaration: DeclarationId): EntryId | null {
        const selected = this.instances.target(owner.specialization, node);
        if (selected === null) return this.entryFor(declaration);
        return this.targetEntry(selected);
    }

    contextFor(node: NodeId): ContextId | null {
        const occurrence = this.declarations.at(node.index());
        if (occurrence === 0) return null;
        const offset = this.offsets.at(occurrence - 1);
        return rowAt(this.contexts, offset) === null ? null : new ContextId(offset);
    }

    width(first: ContextId): uint32 {
        const next = this.context(first).declaration.index() + 1;
        const end = next === this.offsets.count() ? rowCount(this.contexts) : this.offsets.at(next);
        return end - first.index();
    }

    parameterAt(node: NodeId): uint32 | null { return this.sites.parameterAt(this.ops, node); }
    takesPayload(argument: NodeId): boolean { return this.sites.takesPayload(argument); }
    actionAt(node: owned<NodeId>): Action | null { return this.sites.action(node); }
    actionTypeAt(node: NodeId): TypeId | null { return this.sites.actionType(node); }

    private owns(node: NodeId, owner: CheckedContext): boolean {
        return this.declarations.at(node.index()) === owner.declaration.index() + 1;
    }

    actionIn(node: owned<NodeId>, context: owned<ContextId>): Action | null {
        if (!this.owns(node, this.context(context))) return null;
        return this.sites.action(node);
    }

    headerAt(node: NodeId, context: ContextId): HeaderUse | null {
        const owner = this.context(context);
        if (!this.owns(node, owner)) return null;
        const role = this.sites.header(node);
        return role === null || owner.specialization === null ? role : role.specialized();
    }

    hasHeader(node: NodeId, context: ContextId, expected: HeaderUse): boolean {
        const role = this.headerAt(node, context);
        return role !== null && role.same(expected);
    }
}

export class BodyMark implements ImplicitlyCopyable {
    readonly operations: uint32;
    readonly moduleRequests: uint32;
    readonly sites: uint32;
    readonly roots: uint32;
    readonly payloads: uint32;

    readonly skips: uint32;
    readonly checks: uint32;
    readonly retention: uint32;
    readonly replacements: uint32;
    readonly holdings: uint32;
    readonly supplies: uint32;

    constructor(operations: uint32, sites: uint32, roots: uint32, payloads: uint32, failures: FailureChecks, retention: uint32,
        holdings: uint32, replacements: uint32, supplies: uint32, moduleRequests: uint32) {
        this.moduleRequests = moduleRequests;
        this.supplies = supplies;
        this.replacements = replacements;
        this.holdings = holdings;
        this.retention = retention;
        this.skips = failures.skips();
        this.checks = failures.count();
        this.operations = operations;
        this.sites = sites;
        this.roots = roots;
        this.payloads = payloads;
    }
}

export class BodyBuilder {
    ops: Actions;
    constants: AggregateTable;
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
    instances: Instances;
    roots: NodeList;
    moduleRequests: NodeList;
    private decided: Uint32Vector;
    private definitions: List<Definition | null> | null;
    private inventories: List<CheckedScopes>;
    private declarations: Uint32Vector;
    private sites: Sites;
    readonly bindings: borrow<Bindings>;

    constructor(nodes: owned<uint32>, bindings: Bindings) {
        this.ops = new Actions();
        this.constants = AggregateTable.constants();
        this.preparation = new Preparation();
        this.failures = new FailureChecks();
        this.retention = new Retention();
        this.replacements = new Replacements();
        this.continuations = new Continuations();
        this.releases = new Releases();
        this.checking = false;
        this.releaseRoots = null;
        this.substitutions = new Substitutions(null);
        this.instances = new Instances();
        this.definitions = createList<Definition | null>();
        this.inventories = createList<CheckedScopes>();
        this.bindings = bindings;
        this.payloads = new NodeList();
        this.roots = new NodeList();
        this.moduleRequests = new NodeList();
        this.decided = new Uint32Vector(nodes);
        this.declarations = new Uint32Vector(nodes);
        this.sites = new Sites(nodes);
    }

    inputSource(site: NodeId): InputSource | null { return this.bindings.inputSource(site); }

    outsideDeclarations(this: mut<BodyBuilder>, limit: uint32): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        while (this.declarations.count() < limit) {
            this.declarations.append(0);
            this.sites.add(null, null);
        }
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: HeaderUse | null, declaration: DeclarationId,
        slot: uint32 | null): void {
        if (node.index() !== this.declarations.count()) throw new Error("Use outside syntax order");
        this.declarations.append(declaration.index() + 1);
        this.sites.add(role, slot);
    }

    private annotation(this: mut<BodyBuilder>, syntax: Syntax, start: NodeId, end: uint32,
        declaration: DeclarationId, slot: uint32 | null): void {
        for (let index = start.index(); index < end; index += 1) {
            const type = new NodeId(index);
            const kind = syntax.kind(type);
            if (this.bindings.originTerm(type)) this.associate(type, headerOriginTerm, declaration, slot);
            else if (syntax.staticLiteral(type) || this.bindings.staticInput(type) !== null) this.associate(type, headerStaticArgument, declaration, slot);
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
        const count = syntax.namePosition(definition);
        for (let index: uint32 = 0; index < count; index += 1) {
            const modifier = syntax.child(definition, index);
            const form = syntax.kind(modifier);
            this.associate(modifier, modifierUse(form), declaration, null);
            if (form.same(formDecorator)) this.associate(syntax.child(modifier, 0), headerDecoratorName, declaration, null);
        }
        const key = syntax.operatorKey(definition);
        if (key !== null) {
            this.associate(key, headerOperatorKey, declaration, null);
            this.associate(syntax.child(key, 0), headerOperatorBase, declaration, null);
        }
        this.associate(syntax.definitionName(definition), headerDefiningName, declaration, null);
        const list = syntax.typeParameters(definition);
        if (list !== null) {
            this.associate(list, headerTypeParameters, declaration, null);
            for (let position: uint32 = 0; position < syntax.childCount(list); position += 1) {
                const binder = syntax.child(list, position);
                this.associate(binder, headerTypeParameter, declaration, null);
                this.associate(syntax.child(binder, 0), headerTypeParameterName, declaration, null);
                for (let slot: uint32 = 1; slot < syntax.childCount(binder); slot += 1) {
                    const bound = syntax.child(binder, slot);
                    if (syntax.kind(bound).same(formTypeHead)) {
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
                    this.annotation(syntax, constructor ? new NodeId(first.index() + 1) : first, syntax.subtreeEnd(bound), declaration, null);
                }
            }
        }
    }

    private signature(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, limit: uint32): void {
        const receiver = syntax.receiver(definition);
        if (receiver !== null) {
            this.associate(receiver, headerReceiverParameter, declaration, null);
            this.associate(syntax.child(receiver, 0), headerReceiverName, declaration, null);
            this.annotation(syntax, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), declaration, null);
        }
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            this.associate(parameter, headerParameter, declaration, slot);
            this.associate(syntax.child(parameter, 0), headerParameterName, declaration, slot);
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation === null ? limit : annotation.index() : syntax.parameter(definition, slot + 1).index();
            this.annotation(syntax, syntax.child(parameter, 1), end, declaration, slot);
        }
        if (annotation !== null) this.annotation(syntax, annotation, limit, declaration, null);
    }

    typeDeclaration(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        if (rowCount(this.definitions) !== declaration.index()) throw new Error("Type outside declaration order");
        appendRow(this.definitions, valid ? new Definition(syntax, declaration, null, null) : null);
        const kind = syntax.kind(definition);
        let role: HeaderUse;
        if (kind.same(formInterface)) role = headerInterface;
        else if (kind.same(formExternalFunction)) role = headerExternalFunction;
        else if (kind.same(formRequirement)) role = headerRequirement;
        else if (kind.same(formField)) role = headerField;
        else if (kind.same(formTypeAlias)) role = headerTypeAlias;
        else if (kind.same(formClass)) role = headerClass;
        else throw new Error("Expected type declaration");
        this.head(syntax, declaration, definition, role);
        const implementations = syntax.implementations(definition);
        if (implementations !== null) {
            this.associate(implementations, headerImplements, declaration, null);
            for (let index: uint32 = 0; index < syntax.childCount(implementations); index += 1) {
                const claim = syntax.child(implementations, index);
                const head = syntax.constraintHead(claim);
                if (head.index() !== claim.index()) this.associate(claim, headerConstraintApplication, declaration, null);
                this.annotation(syntax, head, syntax.subtreeEnd(claim), declaration, null);
            }
        }
        if (kind.same(formRequirement) || kind.same(formExternalFunction)) {
            this.signature(syntax, declaration, definition, syntax.result(definition), end);
        }
        if (kind.same(formField)) this.annotation(syntax, syntax.fieldType(definition), end, declaration, null);
        if (kind.same(formTypeAlias)) this.annotation(syntax, syntax.aliasTarget(definition), end, declaration, null);
    }

    constant(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        if (rowCount(this.definitions) !== declaration.index()) throw new Error("Constant outside declaration order");
        appendRow<Definition | null>(this.definitions, null);
        this.head(syntax, declaration, definition, null);
        const start = syntax.constantValue(definition).index();
        const annotation = syntax.localType(definition);
        if (annotation !== null) this.annotation(syntax, annotation, start, declaration, null);
        this.expressions(syntax, declaration, start, end);
    }

    begin(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, block: NodeId, extent: uint32): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        if (rowCount(this.definitions) !== declaration.index()) throw new Error("Body outside declaration order");
        const template = syntax.isTemplate(declaration.index());
        appendRow<Definition | null>(this.definitions, null);
        const form = syntax.kind(definition);
        this.head(syntax, declaration, definition, callableUse(form, template));
        this.signature(syntax, declaration, definition, annotation, block.index());
        this.associate(block, headerBlock, declaration, null);
        this.expressions(syntax, declaration, block.index() + 1, extent);
    }

    private expressions(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, start: uint32, extent: uint32): void {
        let position = start;
        while (position < extent) {
            const node = new NodeId(position);
            const form = syntax.kind(node);
            this.associate(node, form.same(formBlock) ? headerBlock : form.same(formTypeArguments) ? headerTypeArguments : null, declaration, null);
            position += 1;
            if (form.same(formArrow)) {
                for (let slot: uint32 = 0; slot < syntax.parameterCount(node); slot += 1) {
                    const parameter = syntax.parameter(node, slot);
                    this.associate(parameter, null, declaration, null);
                    this.associate(syntax.child(parameter, 0), null, declaration, null);
                    const annotation = syntax.localType(parameter);
                    if (annotation !== null) this.annotation(syntax, annotation, syntax.subtreeEnd(parameter), declaration, slot);
                }
                const result = syntax.arrowResult(node);
                position = syntax.arrowBody(node).index();
                if (result !== null) this.annotation(syntax, result, position, declaration, null);
            } else if (form.same(formLet) || form.same(formConst) || form.same(formUninitializedLet)) {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                const annotation = syntax.localType(node);
                if (annotation !== null) {
                    position = syntax.subtreeEnd(annotation);
                    this.annotation(syntax, annotation, position, declaration, null);
                }
            } else if (form.same(formTypeArguments)) {
                position = syntax.subtreeEnd(node);
                for (let index: uint32 = 0; index < syntax.childCount(node); index += 1) {
                    const argument = syntax.child(node, index);
                    if (syntax.staticLiteral(argument) || this.bindings.inputSource(argument) !== null) {
                        this.associate(argument, null, declaration, null);
                        if (syntax.kind(argument).same(formNegativeArgument)) {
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
        this.ops.commit();
        this.decided.clear();
        return this.mark();
    }

    mark(): BodyMark {
        return new BodyMark(this.ops.mark(), this.decided.count(), this.roots.count(), this.payloads.count(), this.failures,
            this.retention.mark(), this.continuations.mark(), this.replacements.mark(), this.instances.interfaces.count(),
            this.moduleRequests.count());
    }

    since(mark: BodyMark): uint32 { return this.decided.count() - mark.sites; }

    rewind(this: mut<BodyBuilder>, mark: BodyMark): void {
        while (this.decided.count() > mark.sites) this.sites.discard(this.decided.pop());
        this.ops.rewind(mark.operations);
        this.instances.interfaces.rewind(mark.supplies);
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
        const form = syntax.kind(root);
        if (!form.same(formConditional) && !form.same(formCoalesce)) return true;
        // Commit only after the enclosing use has selected its convention.
        let pending = new NodeList();
        pending.append(root);
        while (pending.count() !== 0) {
            const choice = pending.pop();
            if (!reports.admitWork(chargeRelation, 2, syntax.span(choice))) return false;
            const action = this.action(choice);
            if (action === null || (!action.kind.same(actConditional) && !action.kind.same(actCoalesce))) throw new Error("Missing choice");
            const result = action.type;
            const present = action.kind.same(actCoalesce) ? this.ops.coalesce.get(action).present : null;
            const start = syntax.childCount(choice) - 2;
            for (let slot = start; slot < start + 2; slot += 1) {
                const operand = syntax.child(choice, slot);
                const value = this.actionType(operand);
                if (value === null) return false;
                const actual = slot === start && present !== null ? present : value;
                if (!this.fitSource(syntax, headers, operand, result, actual, access, reports)) return false;
                const child = this.delivered(syntax, operand);
                if (syntax.kind(child).same(formConditional) || syntax.kind(child).same(formCoalesce)) pending.append(child);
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
            let argumentsList = new TypeList();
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
            this.instances.interfaces.record(new InterfaceSupply(node, source, selected, head, access.value() ? ownedPassing : readPassing));
        }
        return true;
    }

    templateSite(syntax: Syntax, node: NodeId): boolean {
        const owner = this.declarations.at(node.index());
        if (owner === 0) throw new Error("Demand outside declaration");
        return syntax.isTemplate(owner - 1);
    }

    demand(this: mut<BodyBuilder>, syntax: Syntax, node: NodeId): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        if (this.preparation.trial()) return;
        if (!this.templateSite(syntax, node)) this.roots.append(node);
    }

    groups(this: mut<BodyBuilder>, syntax: Syntax, node: NodeId, type: TypeId): NodeId {
        let current = node;
        while (syntax.kind(current).same(formGroupedExpression)) {
            this.decide(current, evaluation(actGroup, type));
            current = syntax.child(current, 0);
        }
        return current;
    }

    decide(this: mut<BodyBuilder>, node: NodeId, action: owned<Action>): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        this.sites.decide(node, action);
        this.decided.append(node.index());
    }

    action(node: owned<NodeId>): Action | null { return this.sites.action(node); }
    decision(node: owned<NodeId>): Action { return this.sites.decision(node); }
    actionType(node: NodeId): TypeId | null { return this.sites.actionType(node); }

    recordExecution(this: mut<BodyBuilder>, syntax: Syntax, headers: Headers, owner: DeclarationId,
        writes: Initialization, node: NodeId, active: boolean, reports: mut<Reports>): boolean {
        if (!active) {
            this.failures.exclude(this.ops, syntax, headers, node, this.sites.decision(node));
            return true;
        }
        return !headers.protectsReceivers()
            || this.replacements.observe(this.ops, syntax, this.bindings, headers, owner, writes, node, this.sites.decision(node), reports);
    }

    resolveComptime(this: mut<BodyBuilder>, node: NodeId, instance: InstanceId | null, value: ConstantValue): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        let action = this.sites.decision(node);
        if (!action.kind.same(actComptime)) throw new Error("Missing compile-time operation");
        this.ops.comptime.edit(action).resolve(instanceKey(instance), value);
    }

    reachSuspension(this: mut<BodyBuilder>, node: NodeId): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        let operation = this.sites.decision(node);
        if (!operation.kind.same(actAwait) && !operation.kind.same(actYield)) throw new Error("Missing suspension");
        this.ops.suspension.edit(operation).reach();
    }

    settleIndex(this: mut<BodyBuilder>, node: NodeId, index: uint32): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        this.sites.settleIndex(this.ops, node, index);
    }

    delivered(syntax: Syntax, source: NodeId): NodeId {
        const site = syntax.ungroup(source);
        const action = this.action(site);
        if (action === null || !action.kind.same(actUnsafe)) return site;
        const literal = syntax.ungroup(syntax.argument(site, 0));
        return syntax.ungroup(syntax.arrowBody(literal));
    }

    copyInput(this: mut<BodyBuilder>, node: NodeId): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        this.sites.copyInput(this.ops, node);
    }

    copyResult(this: mut<BodyBuilder>, node: NodeId): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        let action = this.sites.decision(node);
        if (action.kind.same(actMethodCall)) this.ops.methodCall.edit(action).resultCopy = true;
        else if (action.kind.same(actSourceCall)) this.ops.sourceCall.edit(action).resultCopy = true;
        else if (action.kind.same(actExternalCall)) this.ops.externalCall.edit(action).resultCopy = true;
        else if (action.kind.same(actValueCall)) this.ops.valueCall.edit(action).resultCopy = true;
        else if (this.ops.slot.accepts(action.kind)) this.ops.slot.edit(action).resultCopy = true;
        else throw new Error("No delivery for borrowed result");
    }

    recordInvocation(this: mut<BodyBuilder>, node: NodeId, supplier: NodeId | null): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        let call = this.sites.decision(node);
        if (!call.kind.same(actValueCall)) throw new Error("Missing callable value invocation");
        if (supplier !== null) this.ops.valueCall.edit(call).requireExclusive(supplier);
    }

    capturePlan(arrow: owned<NodeId>): borrow<CapturePlan> {
        const closure = this.action(arrow);
        if (closure === null || !closure.kind.same(actClosure)) throw new Error("Missing closure");
        const plan: borrow<CapturePlan | null> = this.ops.closure.get(closure).captures;
        if (plan === null) throw new Error("Missing capture plan");
        return plan;
    }

    captureAt(arrow: NodeId, slot: uint32): Capture {
        return this.capturePlan(arrow).at(slot);
    }

    recordCaptures(this: mut<BodyBuilder>, arrow: NodeId, plan: owned<CapturePlan>): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        let closure = this.sites.decision(arrow);
        if (!closure.kind.same(actClosure) || this.ops.closure.get(closure).captures !== null) throw new Error("Unexpected capture plan");
        this.ops.closure.edit(closure).captures = move(plan);
    }

    takePayload(this: mut<BodyBuilder>, argument: NodeId): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        this.payloads.append(argument);
    }

    checkedBody(declaration: DeclarationId): CheckedBody | null {
        if (this.definitions === null) throw new Error("Closed bodies");
        const definition = rowAt(this.definitions, declaration.index());
        return definition === null ? null : definition.body;
    }

    openScopes(this: mut<BodyBuilder>, declaration: DeclarationId, first: ScopeId | null): void {
        if (this.checking) throw new Error("Unfinished scope inventory");
        appendRow(this.inventories, new CheckedScopes(declaration, first));
        this.checking = true;
    }

    activeScopes(): borrow<CheckedScopes> {
        if (!this.checking) throw new Error("Missing scope inventory");
        return rowAt(this.inventories, rowCount(this.inventories) - 1);
    }

    editScopes(this: mut<BodyBuilder>): mut<CheckedScopes> {
        if (!this.checking) throw new Error("Missing scope inventory");
        return editLast(this.inventories);
    }

    takeScopes(this: mut<BodyBuilder>): CheckedScopes {
        if (!this.checking) throw new Error("Missing scope inventory");
        this.checking = false;
        return popRow(this.inventories);
    }

    checkedInventory(declaration: DeclarationId): ScopeTableId | null {
        if (this.definitions === null) throw new Error("Closed bodies");
        const definition = rowAt(this.definitions, declaration.index());
        return definition === null ? null : definition.inventory;
    }

    scopes(id: owned<ScopeTableId>): borrow<CheckedScopes> {
        return id.current() ? this.activeScopes() : rowAt(this.inventories, id.index());
    }

    projectOrders(this: mut<BodyBuilder>, id: ScopeTableId, instance: InstanceId, syntax: Syntax, reports: mut<Reports>): boolean {
        return rowAt(this.inventories, id.index()).projectOrders(this.instances.edit(instance), syntax, reports);
    }

    private inventoryAt(site: NodeId): ScopeTableId | null {
        if (this.definitions === null) throw new Error("Closed bodies");
        const owner = this.declarations.at(site.index());
        if (this.checking && !this.preparation.checkingArrow()
            && this.activeScopes().declaration.index() + 1 === owner) return currentInventory;
        return owner === 0 ? null : this.checkedInventory(new DeclarationId(owner - 1));
    }

    releaseAt(site: NodeId, instance: InstanceId | null): ReleaseSlot | null {
        const id = this.inventoryAt(site);
        return id === null ? null : this.instances.release(instance, this.scopes(id).releaseAtSource(site));
    }

    hasReleases(body: NodeId, instance: InstanceId | null): boolean {
        const id = this.inventoryAt(body);
        const count: uint32 = id === null ? 0 : this.scopes(id).releaseCount();
        return instance === null ? count !== 0 : this.instances.request(instance).hasReleases(count);
    }

    cleanupSource(scope: NodeId, instance: InstanceId | null, position: uint32): NodeId | null {
        const id = this.inventoryAt(scope);
        if (id === null) return null;
        const scopes = this.scopes(id);
        const slot = scopes.exitPosition(this.bindings.scopeOf(scope));
        if (slot === null) return null;
        return scopes.rangeAt(slot).cleanupSource(this.instances, instance, position);
    }

    formalSlot(source: NodeId): uint32 | null {
        return this.sites.parameterAt(this.ops, source);
    }

    releaseRootCount(): uint32 {
        return this.releaseRoots === null ? 0 : this.releaseRoots.count();
    }

    releaseRoot(index: uint32): DeclarationId {
        if (this.releaseRoots === null) throw new Error("Missing release root");
        return this.releaseRoots.at(index);
    }

    needsBody(declaration: DeclarationId): boolean {
        if (this.definitions === null) throw new Error("Closed bodies");
        return rowAt(this.definitions, declaration.index()) === null;
    }

    complete(this: mut<BodyBuilder>, syntax: Syntax, scopes: owned<CheckedScopes>, body: CheckedBody | null): void {
        if (this.definitions === null) throw new Error("Closed bodies");
        const declaration = scopes.declaration;
        if (rowAt(this.definitions, declaration.index()) !== null) throw new Error("Already completed body");
        if (body !== null && body.declaration().index() !== declaration.index()) throw new Error("Crossed body inventory");
        if (scopes.releaseCount() > 0 && !syntax.isTemplate(declaration.index())) {
            if (this.releaseRoots === null) this.releaseRoots = new DeclarationList();
            this.releaseRoots.append(declaration);
        }
        const inventory = new ScopeTableId(rowCount(this.inventories));
        appendRow(this.inventories, move(scopes));
        replaceRow<Definition | null>(this.definitions, declaration.index(), new Definition(syntax, declaration, body, inventory));
    }

    finish(this: owned<BodyBuilder>, types: mut<Types>, independent: owned<PairIndex>, reports: mut<Reports>): Bodies | null {
        const definitions = this.definitions;
        if (definitions === null) throw new Error("Closed bodies");
        if (!reports.hasErrors()) this.sites.publish(this.ops, this.continuations);
        this.definitions = null;
        let instances = reports.hasErrors() ? new Instances() : this.instances;
        types.closeEnvironments();
        if (!instances.seal(types, reports)) return null;
        for (let index: uint32 = 0; index < this.payloads.count(); index += 1) {
            this.sites.takePayload(this.payloads.at(index));
        }
        let entries = new Uint32Vector(0xffff_ffff);
        let offsets = new Uint32Vector(rowCount(definitions));
        let contexts = createList<CheckedContext | null>();
        let next: uint32 = 0;
        for (let position: uint32 = 0; position < rowCount(definitions); position += 1) {
            const row = rowAt(definitions, position);
            offsets.append(rowCount(contexts));
            if (row === null) {
                appendRow<CheckedContext | null>(contexts, null);
                continue;
            }
            const id = row.executable ? new EntryId(entries.count()) : null;
            if (id !== null) entries.append(rowCount(contexts));
            appendRow<CheckedContext | null>(contexts, new CheckedContext(row, row.body, id, null));
            while (next < instances.count()) {
                let instance = instances.ordered(next);
                if (instance.declaration.index() !== position) break;
                if (row.body === null || row.executable) throw new Error("Expected body template");
                const entry = new EntryId(entries.count());
                instance.publish(entry);
                entries.append(rowCount(contexts));
                const body = row.body.specialize(instance);
                appendRow<CheckedContext | null>(contexts, new CheckedContext(row, body, entry, instance.id));
                next += 1;
            }
        }
        if (next !== instances.count()) throw new Error("Unpublished instances");
        this.ops.commit();
        return new Bodies(this.ops, entries, contexts, this.declarations, this.sites, offsets, instances, independent, this.inventories, this.constants);
    }
}
