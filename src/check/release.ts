import { chargeFlow, chargeStorage } from "../model/charges.js";
import { issueARROW02, issueFINISH02, issueORIGIN02 } from "../model/codes.js";
import { kindApplication, kindCallable, kindError, kindFixedArray, kindGuard, kindInterface, kindMutex, kindNever,
    kindNominal, kindSequence, kindShared, kindTask, kindUnion, kindVariable, kindWeak } from "../model/type-kinds.js";
import { actAwait, actBindLocal, actClosure, actConditionalFieldWrite, actConditionalLocalWrite,
    actConditionalParameterWrite, actConstruct, actDeclareLocal, actExplicitCopy, actExplicitMove, actExternalCall,
    actFieldPlace, actFixedArrayElements, actFixedArrayZero, actInitializeField, actInitializeLocal,
    actInitializeParameter, actMethodCall, actMoveClosure, actOperatorCall, actOperatorUpdate, actReplaceField,
    actReplaceIndex, actReplaceLocal, actReplaceParameter, actReplacePayload, actResourceBuild, actResourceCall,
    actSourceCall, actValueCall } from "./action-kinds.js";
import { formArrow, formConstructor, formField, formMethod, formModuleConstant, formUninitializedLet, formUsing } from "../syntax/forms.js";
import { installedType } from "./refinement.js";
import type { Bindings } from "../binding/scopes.js";
import { NodeList } from "../model/id-lists.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { TypeList, type Types } from "../types/formation.js";
import type { Substitutions } from "../types/substitution.js";
import type { BodyBuilder, CheckedScopes } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { LocalFlow } from "./locals.js";
import { selectedSignature, type Action, type Actions } from "./operations.js";
import { captureRisk, disposalRisk, type FailureChecks, holeRisk } from "./failures.js";
import { cleanupConflict, type OperandExits } from "./operand-exits.js";
import type { Place } from "./places.js";
import { bindInput } from "./inputs.js";
import { checkTransfer } from "./transport.js";

class ReleaseRole implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Unknown cleanup role");
        this.code = code;
    }

    binding(): boolean { return this.code === 0; }
    temporary(): boolean { return this.code === 1; }
    installation(): boolean { return this.code === 2; }
    overwrite(): boolean { return this.code === 3; }
}

export const bindingRelease = new ReleaseRole(0);
const temporaryRelease = new ReleaseRole(1);
const installationRelease = new ReleaseRole(2);
const overwriteRelease = new ReleaseRole(3);

class ReleaseDuty implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown cleanup duty");
        this.code = code;
    }

    automatic(): boolean { return this.code === 0; }
    guard(): boolean { return this.code === 1; }
    completion(): boolean { return this.code === 2; }
}

const automaticRelease = new ReleaseDuty(0);
const guardRelease = new ReleaseDuty(1);
const requiredCompletion = new ReleaseDuty(2);

export class ReleaseSlot implements ImplicitlyCopyable {
    readonly source: NodeId;
    readonly storage: TypeId;
    readonly role: ReleaseRole;
    readonly duty: ReleaseDuty;
    readonly region: NodeId;

    constructor(source: NodeId, storage: TypeId, role: ReleaseRole, duty: ReleaseDuty, region: NodeId) {
        this.source = source;
        this.storage = storage;
        this.role = role;
        this.duty = duty;
        this.region = region;
    }
}

export class DropSite implements ImplicitlyCopyable {
    readonly receiver: TypeId;
    readonly hook: DeclarationId;

    constructor(receiver: TypeId, hook: DeclarationId) {
        this.receiver = receiver;
        this.hook = hook;
    }
}

class ReleaseEffects implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly opaquePayload: boolean;

    constructor(first: uint32, count: uint32, opaquePayload: boolean) {
        this.first = first;
        this.count = count;
        this.opaquePayload = opaquePayload;
    }
}

class HookTable {
    private hooks: List<DropSite>;
    private first: uint32;
    opaquePayload: boolean;

    constructor() {
        this.hooks = createList<DropSite>();
        this.first = 0;
        this.opaquePayload = false;
    }

    add(this: mut<HookTable>, site: DropSite): void { appendRow(this.hooks, site); }

    discard(this: mut<HookTable>): void {
        while (rowCount(this.hooks) > this.first) popRow(this.hooks);
        this.opaquePayload = false;
    }

    finish(this: mut<HookTable>): ReleaseEffects {
        const end = rowCount(this.hooks);
        const effects = new ReleaseEffects(this.first, end - this.first, this.opaquePayload);
        this.first = end;
        this.opaquePayload = false;
        return effects;
    }

    at(effects: ReleaseEffects, position: uint32): DropSite {
        if (position >= effects.count) throw new Error("Invalid hook position");
        return rowAt(this.hooks, effects.first + position);
    }
}

class StorageProfile implements ImplicitlyCopyable {
    readonly duty: ReleaseDuty | null;
    readonly mandatory: boolean;
    readonly borrows: boolean;
    private readonly possible: boolean;
    readonly usesLoans: boolean;

    constructor(duty: ReleaseDuty | null, mandatory: boolean, borrows: boolean, possible: boolean, usesLoans: boolean) {
        this.duty = duty;
        this.mandatory = mandatory;
        this.borrows = borrows;
        this.possible = possible;
        this.usesLoans = usesLoans;
    }

    needsFinish(): boolean { return this.duty !== null && this.duty.completion(); }
    canCarry(): boolean { return this.borrows || this.possible; }
}

class StorageWork {
    inline: TypeList;
    persistent: TypeList;

    constructor() {
        this.inline = new TypeList();
        this.persistent = new TypeList();
    }

    append(this: mut<StorageWork>, type: TypeId, detached: boolean): void {
        if (detached) this.persistent.append(type);
        else this.inline.append(type);
    }

    empty(): boolean { return this.inline.count() === 0 && this.persistent.count() === 0; }
}

export class Releases {
    private positions: PairIndex;
    private profiles: List<StorageProfile>;
    private readonly scalar: StorageProfile;
    private hooks: HookTable | null;
    private effectsByType: List<ReleaseEffects>;

    constructor() {
        this.positions = new PairIndex();
        this.profiles = createList<StorageProfile>();
        this.scalar = new StorageProfile(null, false, false, false, false);
        this.hooks = null;
        this.effectsByType = createList<ReleaseEffects>();
    }

    private hookTable(this: mut<Releases>): mut<HookTable> {
        if (this.hooks === null) this.hooks = new HookTable();
        return this.hooks;
    }

    private classify(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, substitutions: mut<Substitutions>, root: TypeId,
        origin: NodeId, discover: boolean, reports: mut<Reports>): StorageProfile | null {
        const site = syntax.span(origin);
        let seen = new PairIndex();
        let work = new StorageWork();
        let conditional: StorageWork | null = null;
        let contingent = false;
        work.inline.append(root);
        let duty: ReleaseDuty | null = null;
        let mandatory = false;
        let borrows = false;
        let possible = false;
        let usesLoans = false;
        while (true) {
            if (work.empty()) {
                if (conditional === null) break;
                work = move(conditional);
                conditional = null;
                contingent = true;
            }
            if (!reports.admitWork(chargeStorage, 1, site)) return null;
            const detached = work.inline.count() === 0;
            const type = detached ? work.persistent.pop() : work.inline.pop();
            if (seen.insert(type.index(), contingent ? 1 : 0, 0) !== null) continue;
            const kind = headers.types().kind(type);
            if (kind.same(kindFixedArray)) {
                const extent = headers.types().size(headers.types().extent(type));
                if (extent !== null && extent === 0) continue;
                const element = headers.types().argument(type, 0);
                // The element may owe cleanup but a symbolic array can still
                // close to empty. Hook discovery visits every potential owner.
                if (extent === null && !contingent && !discover) {
                    if (conditional === null) conditional = new StorageWork();
                    conditional.append(element, detached);
                } else work.append(element, detached);
            } else if (kind.same(kindUnion)) {
                const width = headers.types().alternativeCount(type);
                if (!reports.admitWork(chargeStorage, width, site)) return null;
                for (let index: uint32 = 0; index < width; index += 1) work.append(headers.types().alternative(type, index), detached);
            } else if (kind.same(kindNominal)) {
                const owner = headers.types().nominalOwner(type);
                const hook = headers.dropHook(owner);
                const reference = bindings.hasReferenceDecorator(owner);
                if ((reference || hook !== null) && duty === null) duty = automaticRelease;
                if (hook !== null) {
                    if (!detached) usesLoans = true;
                    if (discover) this.hookTable().add(new DropSite(type, hook));
                }
                if (headers.requiresFinish(owner)) {
                    if (!contingent) mandatory = true;
                    duty = requiredCompletion;
                }
                const end = bindings.count();
                for (let index = owner.index() + 1; index < end && syntax.belongsTo(index, owner.index()); index += 1) {
                    if (!reports.admitWork(chargeStorage, 1, site)) return null;
                    const field = syntax.definition(index);
                    if (!syntax.kind(field).same(formField)) continue;
                    if (!headers.loanAccess(bindings, syntax.fieldType(field)).value()) {
                        if (!detached && !reference) {
                            if (contingent) possible = true;
                            else borrows = true;
                        }
                        continue;
                    }
                    const storage = headers.typeAt(field);
                    if (storage === null) return null;
                    const actual = substitutions.member(headers.editTypes(), type, storage, reports, site);
                    if (actual === null) return null;
                    work.append(actual, reference || detached);
                }
            } else if (kind.same(kindVariable) || kind.same(kindApplication)) {
                if (!detached) {
                    duty = requiredCompletion;
                    possible = true;
                }
            } else if (kind.same(kindGuard)) {
                if (!detached) {
                    if (contingent) possible = true;
                    else borrows = true;
                }
            } else if (kind.same(kindShared) || kind.same(kindWeak) || kind.same(kindMutex) || kind.same(kindTask)
                || kind.same(kindSequence) || kind.same(kindInterface) || kind.same(kindCallable) || kind.same(kindError)) {
                if (!detached && (kind.same(kindCallable) || kind.same(kindInterface))) possible = true;
                if (!detached && kind.same(kindInterface)) usesLoans = true;
                if (duty === null) duty = automaticRelease;
                if (discover) {
                    if (kind.same(kindInterface) || kind.same(kindCallable)) this.hookTable().opaquePayload = true;
                    if (kind.same(kindShared) || kind.same(kindMutex)) work.persistent.append(headers.types().argument(type, 0));
                }
            }
        }
        return new StorageProfile(duty, mandatory, borrows, possible, usesLoans);
    }

    effects(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, substitutions: mut<Substitutions>,
        type: TypeId, site: NodeId, reports: mut<Reports>): ReleaseEffects | null {
        const existing = this.positions.lookup(type.index(), 1);
        if (existing !== null) return rowAt(this.effectsByType, existing);
        if (this.classify(syntax, bindings, headers, substitutions, type, site, true, reports) === null) {
            if (this.hooks !== null) this.hooks.discard();
            return null;
        }
        const effects = this.hookTable().finish();
        this.positions.insert(type.index(), 1, rowCount(this.effectsByType));
        appendRow(this.effectsByType, effects);
        return effects;
    }

    hook(effects: ReleaseEffects, position: uint32): DropSite {
        if (this.hooks === null) throw new Error("Missing release hooks");
        return this.hooks.at(effects, position);
    }

    initialClose(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, substitutions: mut<Substitutions>,
        storage: TypeId, source: NodeId, site: Span, reports: mut<Reports>): boolean {
        const profile = this.profile(syntax, bindings, headers, substitutions, storage, source, reports);
        if (profile === null) return false;
        if (profile.borrows) {
            reports.report(Finding.access(issueORIGIN02, syntax.span(source), site));
            return false;
        }
        // An open owner may become trivial. A known completion duty cannot
        // be discharged by any instruction in a body that never starts.
        if (profile.mandatory || (profile.needsFinish() && !headers.types().open(storage))) {
            return abandon(site, syntax.span(source), reports);
        }
        return true;
    }

    profile(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, substitutions: mut<Substitutions>,
        storage: TypeId, site: NodeId, reports: mut<Reports>): StorageProfile | null {
        const kind = headers.types().kind(storage);
        if (!kind.same(kindNominal) && !kind.same(kindUnion) && !kind.same(kindFixedArray) && !kind.same(kindVariable)
            && !kind.same(kindApplication) && !kind.same(kindInterface) && !kind.same(kindCallable) && !kind.same(kindShared) && !kind.same(kindWeak)
            && !kind.same(kindMutex) && !kind.same(kindTask) && !kind.same(kindSequence) && !kind.same(kindError) && !kind.same(kindGuard)) return this.scalar;
        const prior = this.positions.lookup(storage.index(), 0);
        if (prior !== null) return rowAt(this.profiles, prior);
        const profile = this.classify(syntax, bindings, headers, substitutions, storage, site, false, reports);
        if (profile !== null) {
            this.positions.insert(storage.index(), 0, rowCount(this.profiles));
            appendRow(this.profiles, profile);
        }
        return profile;
    }
}

function unspent(syntax: Syntax, writes: Initialization, slot: ReleaseSlot): boolean {
    return !writes.ownerState(slot.source, !syntax.kind(slot.source).same(formUninitializedLet)).empty();
}

function abandon(site: Span, source: Span, reports: mut<Reports>): boolean {
    reports.report(Finding.release(issueFINISH02, site, source));
    return false;
}

class PendingInput {
    readonly source: NodeId;
    readonly call: NodeId;
    readonly slot: uint32;

    constructor(source: NodeId, call: NodeId, slot: uint32) {
        this.source = source;
        this.call = call;
        this.slot = slot;
    }
}

export class PreparedInputs {
    private held: List<PendingInput>;

    constructor() {
        this.held = createList<PendingInput>();
    }

    acquire(this: mut<PreparedInputs>, source: NodeId, call: NodeId, slot: uint32): void {
        appendRow(this.held, new PendingInput(source, call, slot));
    }

    first(): NodeId | null {
        return rowCount(this.held) === 0 ? null : rowAt(this.held, 0).source;
    }

    handoff(this: mut<PreparedInputs>, ops: Actions, syntax: Syntax, headers: Headers, site: NodeId, action: Action, reports: mut<Reports>): boolean {
        while (rowCount(this.held) !== 0) {
            if (rowAt(this.held, rowCount(this.held) - 1).call.index() !== site.index()) break;
            if (!reports.admitWork(chargeFlow, 1, syntax.span(site))) return false;
            const input = popRow(this.held);
            const first = syntax.firstArgument(site);
            const signature = selectedSignature(ops, action);
            if (input.slot < first) {
                if (action.kind.same(actMethodCall) && ops.methodCall.get(action).target.takesReceiver()) continue;
            } else if (signature !== null && headers.types().parameterAccess(signature, input.slot - first).owned()) continue;
            return abandon(syntax.span(site), syntax.span(input.source), reports);
        }
        return true;
    }
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
    storage: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    const kind = headers.types().kind(storage);
    const retained = kind.same(kindShared) || kind.same(kindMutex);
    const checked = retained ? headers.types().argument(storage, 0) : storage;
    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, checked, site, reports);
    if (profile === null) return false;
    if (!profile.mandatory && (headers.types().open(checked) || !profile.needsFinish())) return true;
    if (!retained && kind.same(kindNominal) && headers.requiresFinish(headers.types().nominalOwner(storage))) return true;
    const origin = headers.types().kind(checked).same(kindNominal) ? bindings.nameNode(headers.types().nominalOwner(checked)) : site;
    return abandon(syntax.span(site), syntax.span(origin), reports);
}

function mustFinish(inventory: CheckedScopes, node: NodeId): boolean {
    const slot = inventory.releaseAtSource(node);
    return slot !== null && slot.duty.completion();
}

export function producesObligation(inventory: CheckedScopes, node: NodeId): boolean {
    const slot = inventory.releaseAtSource(node);
    return slot !== null && slot.role.temporary() && slot.duty.completion();
}

export class Resources {
    private slots: List<ReleaseSlot>;
    private mandatory: PairIndex;
    private children: List<Place>;
    private constructorOwner: boolean;
    private installations: PairIndex;
    private fields: List<Place>;
    private cases: PairIndex | null;
    private interested: PairIndex;
    readonly root: NodeId;

    constructor(root: NodeId) {
        this.slots = createList<ReleaseSlot>();
        this.mandatory = new PairIndex();
        this.children = createList<Place>();
        this.constructorOwner = false;
        this.installations = new PairIndex();
        this.fields = createList<Place>();
        this.cases = null;
        this.interested = new PairIndex();
        this.root = root;
    }

    private track(this: mut<Resources>, syntax: Syntax, headers: mut<Headers>, builder: mut<BodyBuilder>, writes: mut<Initialization>,
        place: Place, actual: TypeId, reports: mut<Reports>): boolean {
        const storage = place.storage;
        if (!headers.types().kind(storage).same(kindUnion)) return true;
        if (this.cases === null) this.cases = new PairIndex();
        if (this.cases.insert(storage.index(), 0, 0) === null) {
            const count = headers.types().alternativeCount(storage);
            if (!reports.admitWork(chargeStorage, count, syntax.span(place.root))) return false;
            for (let index: uint32 = 0; index < count; index += 1) {
                const arm = headers.types().alternative(storage, index);
                const profile = builder.releases.profile(syntax, builder.bindings, headers, builder.substitutions, arm, place.root, reports);
                if (profile === null) return false;
                this.cases.insert(arm.index(), 1, profile.needsFinish() ? 1 : 0);
            }
        }
        writes.trackCases(place, headers.editTypes(), actual);
        return true;
    }

    private owes(types: Types, storage: TypeId, actual: TypeId, site: Span, reports: mut<Reports>): boolean {
        if (storage.index() === actual.index() || this.cases === null) return true;
        if (types.kind(actual).same(kindNever)) return false;
        if (!types.kind(actual).same(kindUnion)) {
            const obligation = this.cases.lookup(actual.index(), 1);
            return obligation === null || obligation !== 0;
        }
        const count = types.alternativeCount(actual);
        if (!reports.admitWork(chargeFlow, count, site)) return false;
        for (let index: uint32 = 0; index < count; index += 1) {
            const obligation = this.cases.lookup(types.alternative(actual, index).index(), 1);
            if (obligation === null || obligation !== 0) return true;
        }
        return false;
    }

    hasBindings(): boolean { return rowCount(this.slots) !== 0; }

    terminal(place: Place): boolean {
        return this.mandatory.lookup(place.id.index(), 0) !== null;
    }

    register(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        source: NodeId, storage: TypeId, role: ReleaseRole, region: NodeId, reports: mut<Reports>): boolean {
        const guard = syntax.kind(source).same(formUsing);
        const profile = guard ? null : builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, source, reports);
        if (!guard && profile === null) return false;
        const duty = profile === null ? guardRelease : profile.duty;
        const usesLoans = profile !== null && profile.usesLoans;
        if (duty === null) return true;
        if (!reports.admitWork(chargeFlow, 1, syntax.span(source))) return false;
        const slot = new ReleaseSlot(source, storage, role, duty, region);
        builder.editScopes().recordRelease(slot);
        if (role.binding()) {
            appendRow(this.slots, slot);
            if (usesLoans) this.interested.insert(source.index(), 0, 0);
        }
        if (role.overwrite() && duty.completion()) return abandon(syntax.span(source), syntax.span(region), reports);
        return true;
    }

    start(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        owner: DeclarationId, writes: mut<Initialization>, reports: mut<Reports>): boolean {
        const scope = this.root;
        const kind = syntax.kind(scope);
        if (kind.same(formModuleConstant)) return true;
        const arrow = kind.same(formArrow) ? builder.action(scope) : null;
        const signature = arrow !== null && arrow.kind.same(actClosure) ? arrow.type : headers.callableType(syntax, owner);
        if (kind.same(formConstructor) || (kind.same(formMethod) && headers.receiverAccess(syntax, owner).owned())) {
            const parent = bindings.parent(owner);
            if (parent === null) throw new Error("Missing resource class");
            const receiver = headers.declaredType(syntax, parent);
            if (kind.same(formMethod) && !bindInput(syntax, bindings, headers, builder, writes, scope, receiver, reports)) return false;
            if (kind.same(formConstructor)) {
                this.constructorOwner = headers.requiresFinish(parent);
            } else if (bindings.hasFinishDecorator(owner)) {
                if (!reports.admitWork(chargeFlow, 1, syntax.span(scope))) return false;
                const slot = new ReleaseSlot(scope, receiver, bindingRelease, automaticRelease, scope);
                builder.editScopes().recordRelease(slot);
                appendRow(this.slots, slot);
                const root = writes.places().root(scope, receiver);
                const end = bindings.count();
                for (let index = parent.index() + 1; index < end && syntax.belongsTo(index, parent.index()); index += 1) {
                    if (!reports.admitWork(chargeStorage, 1, syntax.span(scope))) return false;
                    const field = syntax.definition(index);
                    if (!syntax.kind(field).same(formField) || !headers.loanAccess(bindings, syntax.fieldType(field)).value()) continue;
                    const storage = headers.typeAt(field);
                    if (storage === null) return false;
                    const profile = builder.releases.profile(syntax, bindings, headers, builder.substitutions, storage, field, reports);
                    if (profile === null) return false;
                    if (profile.needsFinish()) {
                        const place = writes.places().project(root, bindings.declarationAt(index), storage);
                        this.mandatory.insert(place.id.index(), 0, rowCount(this.children));
                        appendRow(this.children, place);
                        if (!this.track(syntax, headers, builder, writes, place, storage, reports)) return false;
                    }
                }
            } else if (!this.register(syntax, bindings, headers, builder, scope, receiver,
                bindingRelease, scope, reports)) return false;
        }
        const count = headers.types().parameterCount(signature);
        const modifier = syntax.functionModifier(scope);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (!headers.types().parameterAccess(signature, slot).owned()) continue;
            const source = syntax.parameter(scope, slot);
            const storage = headers.types().parameterType(signature, slot);
            if (!bindInput(syntax, bindings, headers, builder, writes, source, storage, reports)
                || !this.register(syntax, bindings, headers, builder, source, storage, bindingRelease, scope, reports)) return false;
            if (headers.types().kind(storage).same(kindUnion) && mustFinish(builder.activeScopes(), source)) {
                const place = writes.places().root(source, storage);
                if (!this.track(syntax, headers, builder, writes, place, storage, reports)) return false;
            }
            if (modifier !== null && modifier.generator
                && !builder.releases.initialClose(syntax, bindings, headers, builder.substitutions, storage, source, modifier.span, reports)) return false;
        }
        return true;
    }

    operation(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        writes: mut<Initialization>, definition: NodeId, node: NodeId, region: NodeId, reports: mut<Reports>): boolean {
        const action = builder.decision(node);
        if (action.kind.same(actBindLocal) || action.kind.same(actDeclareLocal)) {
            if (!builder.output.ops.local.get(action).access.value()) return true;
            const storage = builder.output.ops.local.get(action).storage;
            const uninitialized = action.kind.same(actDeclareLocal);
            if (!this.register(syntax, bindings, headers, builder, node, storage, bindingRelease, region, reports)) return false;
            if (!headers.types().kind(storage).same(kindUnion) || !mustFinish(builder.activeScopes(), node)) return true;
            const actual = uninitialized ? headers.editTypes().primitive(kindNever) : installedType(syntax, builder, node);
            const place = writes.places().root(node, storage);
            return this.track(syntax, headers, builder, writes, place, actual, reports);
        }
        if (action.kind.same(actReplaceLocal) || action.kind.same(actConditionalLocalWrite) || action.kind.same(actInitializeLocal)
            || action.kind.same(actReplaceParameter) || action.kind.same(actConditionalParameterWrite)
            || action.kind.same(actInitializeParameter)) {
            const target = builder.action(syntax.ungroup(syntax.child(node, 0)));
            if (target === null) return false;
            const place = this.cases === null || !headers.types().kind(target.type).same(kindUnion)
                ? null : writes.locate(builder.output.ops, syntax, definition, target);
            const previous = place === null ? target.type : writes.installedCases(place);
            if (!action.kind.same(actInitializeLocal) && !action.kind.same(actInitializeParameter)
                && !this.register(syntax, bindings, headers, builder, node, previous, overwriteRelease, region, reports)) return false;
            if (place !== null) writes.installCases(place, installedType(syntax, builder, node));
            return true;
        }
        if (action.kind.same(actReplacePayload) || action.kind.same(actReplaceIndex) || action.kind.same(actReplaceField)
            || action.kind.same(actInitializeField) || action.kind.same(actConditionalFieldWrite)
            || action.kind.same(actOperatorUpdate)) {
            const left = builder.action(syntax.ungroup(syntax.child(node, 0)));
            if (left === null) return false;
            if (left.kind.same(actFieldPlace) && !builder.output.ops.field.get(left).installation.value()) return true;
            const type = left.type;
            const conditional = action.kind.same(actConditionalFieldWrite);
            const location = left.kind.same(actFieldPlace) ? builder.output.ops.field.get(left).place : null;
            const installation = (action.kind.same(actInitializeField) || conditional)
                && syntax.kind(this.root).same(formConstructor) && left.kind.same(actFieldPlace)
                && location !== null && location.root.index() === this.root.index() && location.depth === 1 ? location : null;
            if (installation === null && action.kind.same(actInitializeField)) return true;
            const field = left.kind.same(actFieldPlace) && !action.kind.same(actOperatorUpdate)
                && this.cases !== null && headers.types().kind(type).same(kindUnion) ? location : null;
            const previous = field === null ? type : writes.installedCases(field);
            if (!this.register(syntax, bindings, headers, builder, node, installation === null ? previous : type,
                installation === null ? overwriteRelease : installationRelease, region, reports)) return false;
            if (installation !== null && mustFinish(builder.activeScopes(), node)) {
                const member = installation.field;
                if (member === null) throw new Error("Missing installation field");
                if (conditional && this.owes(headers.types(), type, previous, syntax.span(node), reports)) {
                    return abandon(syntax.span(node), syntax.span(bindings.nameNode(member)), reports);
                }
                if (reports.stopped()) return false;
                if (this.installations.insert(member.index(), 0, 0) === null) appendRow(this.fields, installation);
                const installed = installedType(syntax, builder, node);
                if (!this.track(syntax, headers, builder, writes, installation, installed, reports)) return false;
            } else if (field !== null) writes.installCases(field, installedType(syntax, builder, node));
            return true;
        }
        const result = action.type;
        if (action.kind.same(actResourceBuild) || action.kind.same(actConstruct) || action.kind.same(actFixedArrayElements)
            || action.kind.same(actFixedArrayZero)) {
            if (!checkConstruction(syntax, bindings, headers, builder, result, node, reports)) return false;
        } else if (action.kind.same(actMethodCall) || action.kind.same(actSourceCall) || action.kind.same(actExternalCall)
            || action.kind.same(actValueCall) || action.kind.same(actOperatorCall)) {
            const signature = selectedSignature(builder.output.ops, action);
            if (signature === null || !headers.types().resultBinding(signature).access.value()) return true;
        } else if (action.kind.same(actClosure)) {
            if (builder.output.ops.closure.get(action).moving || builder.output.ops.closure.get(action).captures === null) return true;
        } else if (!action.kind.same(actExplicitMove) && !action.kind.same(actMoveClosure) && !action.kind.same(actExplicitCopy)
            && !action.kind.same(actResourceCall) && !action.kind.same(actAwait)) return true;
        return this.register(syntax, bindings, headers, builder, node, result, temporaryRelease, region, reports);
    }

    leave(this: mut<Resources>, boundary: NodeId): NodeList | null {
        let result: NodeList | null = null;
        while (rowCount(this.slots) !== 0 && rowAt(this.slots, rowCount(this.slots) - 1).source.index() >= boundary.index()) {
            if (result === null) result = new NodeList();
            result.append(popRow(this.slots).source);
        }
        return move(result);
    }

    check(syntax: Syntax, types: Types, writes: Initialization, boundary: NodeId, site: NodeId, reports: mut<Reports>,
        failures: mut<FailureChecks>, failing: boolean, exits: mut<OperandExits | null>, operand: uint32 | null): boolean {
        const span = syntax.span(site);
        const leaving = boundary.index() === this.root.index();
        if (leaving && syntax.kind(this.root).same(formArrow)) {
            const missing = writes.missingCapture(span, reports);
            if (reports.stopped()) return false;
            if (missing !== null) {
                const origin = syntax.span(missing);
                if (failing) return failures.protect(syntax, site, origin, captureRisk, reports);
                reports.report(Finding.access(issueARROW02, span, origin));
                return false;
            }
        }
        if (leaving && failing) {
            if (this.constructorOwner && writes.readableReceiver()) {
                return failures.protect(syntax, site, syntax.span(this.root), disposalRisk, reports);
            }
            if (!reports.admitWork(chargeFlow, rowCount(this.fields), span)) return false;
            for (let index: uint32 = 0; index < rowCount(this.fields); index += 1) {
                const field = rowAt(this.fields, index);
                if (field.field === null) throw new Error("Missing constructed field");
                if (!writes.field(field.field).empty() && this.owes(types, field.storage, writes.installedCases(field), span, reports)) {
                    return failures.protect(syntax, site, syntax.span(this.root), disposalRisk, reports);
                }
                if (reports.stopped()) return false;
            }
        }
        if (leaving || failing) {
            if (!reports.admitWork(chargeFlow, rowCount(this.children), span)) return false;
            for (let index: uint32 = 0; index < rowCount(this.children); index += 1) {
                const child = rowAt(this.children, index);
                if (writes.spent(child) || !this.owes(types, child.storage, writes.installedCases(child), span, reports)) {
                    if (reports.stopped()) return false;
                    continue;
                }
                if (!failing) return abandon(span, syntax.span(this.root), reports);
                return failures.protect(syntax, site, syntax.span(this.root), disposalRisk, reports);
            }
        }
        for (let index = rowCount(this.slots); index !== 0; index -= 1) {
            const slot = rowAt(this.slots, index - 1);
            if (slot.source.index() < boundary.index()) break;
            if (!reports.admitWork(chargeFlow, 1, span)) return false;
            if (!unspent(syntax, writes, slot)) continue;
            if (slot.duty.completion() && this.owes(types, slot.storage, writes.installedRoot(slot.source, slot.storage), span, reports)) {
                if (!failing) return abandon(span, syntax.span(slot.source), reports);
                return failures.protect(syntax, site, syntax.span(slot.source), disposalRisk, reports);
            }
            if (reports.stopped()) return false;
            if (writes.loans === null) continue;
            const cleanupOnly = this.interested.lookup(slot.source.index(), 0) === null;
            if (!writes.loans.required(slot.source, cleanupOnly)) continue;
            if (operand !== null) {
                if (exits === null) throw new Error("Missing operand cleanup");
                exits.edit(operand, site, !failing).retain(slot.source, cleanupOnly);
                continue;
            }
            const invalid = writes.loans.invalidOnExit(writes, slot.source, span, reports, cleanupOnly);
            if (reports.stopped()) return false;
            if (invalid === null) continue;
            return cleanupConflict(syntax, site, invalid, failures, failing, reports);
        }
        return true;
    }

    suspend(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>, owner: DeclarationId,
        writes: Initialization, site: NodeId, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, rowCount(this.slots), syntax.span(site))) return false;
        for (let index: uint32 = 0; index < rowCount(this.slots); index += 1) {
            const slot = rowAt(this.slots, index);
            if (!unspent(syntax, writes, slot)) continue;
            if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, site, slot.source, slot.storage, reports)) return false;
            builder.continuations.retainBinding(site, slot.source);
        }
        return true;
    }
}

export function releaseFailure(syntax: Syntax, types: Types, builder: mut<BodyBuilder>, locals: mut<LocalFlow>, site: NodeId,
    boundary: NodeId, reports: mut<Reports>, operand: uint32 | null): boolean {
    const hole = locals.writes.holes().outstanding(boundary, syntax.span(site), reports);
    if (reports.stopped()) return false;
    if (hole !== null) return builder.failures.protect(syntax, site, hole, holeRisk, reports);
    return locals.resources === null || locals.resources.check(syntax, types, locals.writes, boundary, site, reports,
        builder.failures, true, locals.exits, operand);
}
