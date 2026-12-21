import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import type { BodyBuilder, CheckedScopes } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { LocalFlow } from "./locals.js";
import { type Action, selectedSignature } from "./operations.js";
import { cleanupConflict, type OperandExit } from "./operand-exits.js";
import type { Place } from "./places.js";
import { checkTransfer } from "./transport.js";

type Duty = "Trivial" | "Release" | "MustFinish";
type ReleaseRole = "Binding" | "Temporary" | "Installation" | "Overwrite";
export type ReleaseKind = "Release" | "GuardRelease" | "MustFinish";

export class ReleaseSlot {
    readonly source: NodeId;
    readonly storage: TypeId;
    readonly role: ReleaseRole;
    readonly kind: ReleaseKind;
    readonly region: NodeId;

    constructor(source: NodeId, storage: TypeId, role: ReleaseRole, kind: ReleaseKind, region: NodeId) {
        this.source = source;
        this.storage = storage;
        this.role = role;
        this.kind = kind;
        this.region = region;
    }
}

export class DropSite {
    readonly receiver: TypeId;
    readonly hook: DeclarationId;

    constructor(receiver: TypeId, hook: DeclarationId) {
        this.receiver = receiver;
        this.hook = hook;
    }
}

class ReleaseEffects {
    readonly hooks = new List<DropSite>();
    opaquePayload = false;
}

class StorageProfile {
    duty: Duty = "Trivial";
    mandatory = false;
    borrows = false;
    possible = false;
    usesLoans = false;
}

function classify(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, root: TypeId,
    origin: NodeId, effects: mut<ReleaseEffects> | null, reports: mut<Reports>): StorageProfile | null {
    const types = headers.types();
    const site = syntax.span(origin);
    const seen = new PairIndex();
    const pending = new List<TypeId>();
    const persistent = new List<TypeId>();
    pending.append(root);
    const result = new StorageProfile();
    while (pending.count() > 0 || persistent.count() > 0) {
        if (!reports.admitWork("storage", 1, site)) return null;
        const detached = pending.count() === 0;
        const queue = detached ? persistent : pending;
        const type = queue.pop();
        if (seen.insert(type.index(), 0, 0) !== null) continue;
        const kind = types.kind(type);
        if (kind === "FixedArray") {
            if (types.size(types.extent(type)) !== 0) queue.append(types.argument(type, 0));
        } else if (kind === "Union") {
            const width = types.alternativeCount(type);
            if (!reports.admitWork("storage", width, site)) return null;
            for (let index: uint32 = 0; index < width; index += 1) queue.append(types.alternative(type, index));
        } else if (kind === "Nominal") {
            const owner = types.nominalOwner(type);
            const hook = headers.dropHook(owner);
            const reference = bindings.decorator(owner)?.kind === "ReferenceDecorator";
            if ((reference || hook !== null) && result.duty === "Trivial") result.duty = "Release";
            if (hook !== null) {
                if (!detached) result.usesLoans = true;
                effects?.hooks.append(new DropSite(type, hook));
            }
            if (headers.requiresFinish(owner)) {
                result.mandatory = true;
                result.duty = "MustFinish";
            }
            const end = bindings.count();
            for (let index = owner.index() + 1; index < end && syntax.containingDeclaration(index) === owner.index(); index += 1) {
                if (!reports.admitWork("storage", 1, site)) return null;
                const field = syntax.definition(index);
                if (syntax.kind(field) !== "Field") continue;
                if (headers.loanAccess(bindings, syntax.fieldType(field)) !== "Value") {
                    if (!detached && !reference) result.borrows = true;
                    continue;
                }
                const storage = headers.typeAt(field);
                if (storage === null) return null;
                const actual = builder.substitutions.member(types, type, storage, reports, site);
                if (actual === null) return null;
                if (reference) persistent.append(actual);
                else queue.append(actual);
            }
        } else if (kind === "Variable" || kind === "Application") {
            if (!detached) {
                result.duty = "MustFinish";
                result.possible = true;
            }
        } else if (kind === "Guard") {
            if (!detached) result.borrows = true;
        } else if (kind === "Shared" || kind === "Weak" || kind === "Mutex" || kind === "Task"
            || kind === "Sequence" || kind === "Interface" || kind === "Callable" || kind === "Error") {
            if (!detached && (kind === "Callable" || kind === "Interface")) result.possible = true;
            if (!detached && kind === "Interface") result.usesLoans = true;
            if (result.duty === "Trivial") result.duty = "Release";
            if (effects !== null) {
                if (kind === "Interface" || kind === "Callable") effects.opaquePayload = true;
                if (kind === "Shared" || kind === "Mutex") persistent.append(types.argument(type, 0));
            }
        }
    }
    return result;
}

export class Releases {
    private readonly positions = new PairIndex();
    private readonly profiles = new List<StorageProfile>();
    private readonly scalar = new StorageProfile();
    private readonly effectsByType = new List<ReleaseEffects>();

    effects(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        type: TypeId, site: NodeId, reports: mut<Reports>): ReleaseEffects | null {
        const existing = this.positions.lookup(type.index(), 1);
        if (existing !== null) return this.effectsByType.at(existing);
        const effects = new ReleaseEffects();
        if (classify(syntax, bindings, headers, builder, type, site, effects, reports) === null) return null;
        this.positions.insert(type.index(), 1, this.effectsByType.count());
        this.effectsByType.append(effects);
        return effects;
    }

    initialClose(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        storage: TypeId, source: NodeId, site: Span, reports: mut<Reports>): boolean {
        const profile = this.profile(syntax, bindings, headers, builder, storage, source, reports);
        if (profile === null) return false;
        if (profile.borrows) {
            reports.report(Finding.access("ORIGIN02", syntax.span(source), site));
            return false;
        }
        // An open owner may become trivial. A known completion duty cannot
        // be discharged by any instruction in a body that never starts.
        if (profile.mandatory || (profile.duty === "MustFinish" && !headers.types().open(storage))) {
            return abandon(site, syntax.span(source), reports);
        }
        return true;
    }

    duty(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        storage: TypeId, site: NodeId, reports: mut<Reports>): Duty | null {
        return this.profile(syntax, bindings, headers, builder, storage, site, reports)?.duty ?? null;
    }

    profile(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        storage: TypeId, site: NodeId, reports: mut<Reports>): StorageProfile | null {
        const kind = headers.types().kind(storage);
        if (kind !== "Nominal" && kind !== "Union" && kind !== "FixedArray" && kind !== "Variable"
            && kind !== "Application" && kind !== "Interface" && kind !== "Callable" && kind !== "Shared" && kind !== "Weak"
            && kind !== "Mutex" && kind !== "Task" && kind !== "Sequence" && kind !== "Error" && kind !== "Guard") return this.scalar;
        const prior = this.positions.lookup(storage.index(), 0);
        if (prior !== null) return this.profiles.at(prior);
        const profile = classify(syntax, bindings, headers, builder, storage, site, null, reports);
        if (profile !== null) {
            this.positions.insert(storage.index(), 0, this.profiles.count());
            this.profiles.append(profile);
        }
        return profile;
    }
}

function unspent(syntax: Syntax, writes: Initialization, slot: ReleaseSlot): boolean {
    return writes.ownerState(slot.source, syntax.kind(slot.source) !== "UninitializedLet") !== "Empty";
}

function abandon(site: Span, source: Span, reports: mut<Reports>): false {
    reports.report(Finding.release("FINISH02", site, source));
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
    private readonly held = new List<PendingInput>();

    acquire(this: mut<PreparedInputs>, source: NodeId, call: NodeId, slot: uint32): void {
        this.held.append(new PendingInput(source, call, slot));
    }

    first(): NodeId | null {
        return this.held.count() === 0 ? null : this.held.at(0).source;
    }

    handoff(this: mut<PreparedInputs>, syntax: Syntax, headers: Headers, site: NodeId, action: Action, reports: mut<Reports>): boolean {
        while (this.held.count() !== 0) {
            const input = this.held.at(this.held.count() - 1);
            if (input.call.index() !== site.index()) break;
            if (!reports.admitWork("flow", 1, syntax.span(site))) return false;
            this.held.pop();
            const first = syntax.firstArgument(site);
            const signature = selectedSignature(action);
            if (input.slot < first) {
                if (action.kind === "MethodCall" && action.target.access === "Owned") continue;
            } else if (signature !== null && headers.types().parameterAccess(signature, input.slot - first) === "OwnedArgument") continue;
            return abandon(syntax.span(site), syntax.span(input.source), reports);
        }
        return true;
    }
}

export function checkConstruction(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
    storage: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    const types = headers.types();
    if (types.open(storage)) return true;
    const kind = types.kind(storage);
    const retained = kind === "Shared" || kind === "Mutex";
    const checked = retained ? types.argument(storage, 0) : storage;
    const duty = builder.releases.duty(syntax, bindings, headers, builder, checked, site, reports);
    if (duty === null) return false;
    if (duty !== "MustFinish") return true;
    if (!retained && kind === "Nominal" && headers.requiresFinish(types.nominalOwner(storage))) return true;
    const origin = types.kind(checked) === "Nominal" ? bindings.nameNode(types.nominalOwner(checked)) : site;
    return abandon(syntax.span(site), syntax.span(origin), reports);
}

export class Resources {
    private readonly slots = new List<ReleaseSlot>();
    private readonly mandatory = new PairIndex();
    private readonly children = new List<Place>();
    private constructorOwner = false;
    private readonly installations = new PairIndex();
    private readonly fields = new List<DeclarationId>();
    private readonly inventory: CheckedScopes;
    private readonly interested = new PairIndex();
    readonly root: NodeId;

    constructor(inventory: CheckedScopes, root: NodeId) {
        this.inventory = inventory;
        this.root = root;
    }

    hasBindings(): boolean { return this.slots.count() !== 0; }

    terminal(place: Place): boolean {
        return this.mandatory.lookup(place.ordinal, 0) !== null;
    }

    register(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        source: NodeId, storage: TypeId, role: ReleaseRole, region: NodeId, reports: mut<Reports>): boolean {
        const guard = syntax.kind(source) === "Using";
        const duty = guard ? "GuardRelease" : builder.releases.duty(syntax, bindings, headers, builder, storage, source, reports);
        if (duty === null) return false;
        if (duty === "Trivial") return true;
        if (!reports.admitWork("flow", 1, syntax.span(source))) return false;
        const slot = new ReleaseSlot(source, storage, role, duty, region);
        this.inventory.recordRelease(slot);
        if (role === "Binding") {
            this.slots.append(slot);
            if (!guard && builder.releases.profile(syntax, bindings, headers, builder, storage, source, reports)?.usesLoans) {
                this.interested.insert(source.index(), 0, 0);
            }
        }
        if (role === "Overwrite" && duty === "MustFinish") return abandon(syntax.span(source), syntax.span(region), reports);
        return true;
    }

    start(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        owner: DeclarationId, writes: mut<Initialization>, reports: mut<Reports>): boolean {
        const kind = syntax.kind(this.root);
        if (kind === "ModuleConstant") return true;
        const arrow = kind === "Arrow" ? builder.action(this.root) : null;
        const signature = arrow?.kind === "Closure" ? arrow.type : headers.callableType(owner);
        if (kind === "Constructor" || (kind === "Method" && headers.receiverAccess(owner) === "Owned")) {
            const parent = bindings.parent(owner);
            if (parent === null) throw new Error("Missing resource class");
            const receiver = headers.declaredType(parent);
            if (kind === "Constructor") {
                this.constructorOwner = headers.requiresFinish(parent);
            } else if (bindings.decorator(owner)?.kind === "FinishDecorator") {
                if (!reports.admitWork("flow", 1, syntax.span(this.root))) return false;
                const slot = new ReleaseSlot(this.root, receiver, "Binding", "Release", this.root);
                this.inventory.recordRelease(slot);
                this.slots.append(slot);
                const root = writes.places().root(this.root, receiver);
                const end = bindings.count();
                for (let index = parent.index() + 1; index < end && syntax.containingDeclaration(index) === parent.index(); index += 1) {
                    if (!reports.admitWork("storage", 1, syntax.span(this.root))) return false;
                    const field = syntax.definition(index);
                    if (syntax.kind(field) !== "Field" || headers.loanAccess(bindings, syntax.fieldType(field)) !== "Value") continue;
                    const storage = headers.typeAt(field);
                    if (storage === null) return false;
                    const duty = builder.releases.duty(syntax, bindings, headers, builder, storage, field, reports);
                    if (duty === null) return false;
                    if (duty === "MustFinish") {
                        const place = writes.places().project(root, bindings.declarationAt(index), storage);
                        this.mandatory.insert(place.ordinal, 0, this.children.count());
                        this.children.append(place);
                    }
                }
            } else if (!this.register(syntax, bindings, headers, builder, this.root, receiver,
                "Binding", this.root, reports)) return false;
        }
        const types = headers.types();
        const count = types.parameterCount(signature);
        const modifier = syntax.functionModifier(this.root);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (types.parameterAccess(signature, slot) !== "OwnedArgument") continue;
            const source = syntax.parameter(this.root, slot);
            const storage = types.parameterType(signature, slot);
            if (!this.register(syntax, bindings, headers, builder, source, storage, "Binding", this.root, reports)) return false;
            if (modifier?.kind === "Generator"
                && !builder.releases.initialClose(syntax, bindings, headers, builder, storage, source, modifier.span, reports)) return false;
        }
        return true;
    }

    produced(node: NodeId): boolean {
        const slot = this.inventory.releaseAtSource(node, null);
        return slot?.role === "Temporary" && slot.kind === "MustFinish";
    }

    operation(this: mut<Resources>, syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>,
        node: NodeId, action: Action, region: NodeId, reports: mut<Reports>): boolean {
        switch (action.kind) {
            case "BindLocal":
            case "DeclareLocal":
                return action.access !== "Value" || this.register(syntax, bindings, headers, builder, node, action.storage,
                    "Binding", region, reports);
            case "ReplaceLocal": case "ConditionalLocalWrite":
            case "ReplaceParameter": case "ConditionalParameterWrite": {
                const target = builder.action(syntax.ungroup(syntax.child(node, 0)));
                return target !== null && this.register(syntax, bindings, headers, builder, node, target.type,
                    "Overwrite", region, reports);
            }
            case "ReplacePayload": case "ReplaceIndex": case "ReplaceField":
            case "InitializeField": case "ConditionalFieldWrite": case "OperatorUpdate": {
                const left = builder.action(syntax.ungroup(syntax.child(node, 0)));
                if (left === null) return false;
                const installation = action.kind === "InitializeField" || action.kind === "ConditionalFieldWrite";
                if (left.kind === "FieldPlace" && left.installation !== "Value") return true;
                if (!this.register(syntax, bindings, headers, builder, node, left.type,
                    installation ? "Installation" : "Overwrite", region, reports)) return false;
                if (installation && left.kind === "FieldPlace" && this.inventory.releaseAtSource(node, null)?.kind === "MustFinish") {
                    if (action.kind === "ConditionalFieldWrite") return abandon(syntax.span(node), syntax.span(bindings.nameNode(left.field)), reports);
                    if (syntax.kind(this.root) === "Constructor" && left.place?.root.index() === this.root.index() && left.place.depth === 1) {
                        if (this.installations.insert(left.field.index(), 0, 0) === null) this.fields.append(left.field);
                    }
                }
                return true;
            }
            case "ResourceBuild": case "Construct": case "FixedArrayElements": case "FixedArrayZero":
                if (!checkConstruction(syntax, bindings, headers, builder, action.type, node, reports)) return false;
                break;
            case "MethodCall": case "SourceCall": case "ExternalCall": case "ValueCall": case "OperatorCall": {
                const signature = selectedSignature(action);
                if (signature === null || headers.types().resultBinding(signature).access !== "Value") return true;
                break;
            }
            case "Closure":
                if (action.moving || action.captures === null) return true;
                break;
            case "ExplicitMove":
            case "MoveClosure": case "ExplicitCopy": case "ResourceCall": case "Await":
                break;
            default: return true;
        }
        return this.register(syntax, bindings, headers, builder, node, action.type, "Temporary", region, reports);
    }

    leave(this: mut<Resources>, boundary: NodeId): List<ReleaseSlot> | null {
        let result: List<ReleaseSlot> | null = null;
        while (this.slots.count() !== 0 && this.slots.at(this.slots.count() - 1).source.index() >= boundary.index()) {
            result ??= new List<ReleaseSlot>();
            result.append(this.slots.pop());
        }
        return result;
    }

    check(syntax: Syntax, writes: Initialization, boundary: NodeId, site: NodeId, reports: mut<Reports>,
        failure: mut<BodyBuilder> | null, operand: mut<OperandExit> | null = null): boolean {
        const span = syntax.span(site);
        const leaving = boundary.index() === this.root.index();
        if (leaving && failure !== null) {
            if (this.constructorOwner && writes.readableReceiver()) {
                return failure.failures.protect(syntax, site, syntax.span(this.root), "Disposal", reports);
            }
            if (!reports.admitWork("flow", this.fields.count(), span)) return false;
            for (let index: uint32 = 0; index < this.fields.count(); index += 1) {
                if (writes.field(this.fields.at(index)) !== "Empty") {
                    return failure.failures.protect(syntax, site, syntax.span(this.root), "Disposal", reports);
                }
            }
        }
        if (leaving || failure !== null) {
            if (!reports.admitWork("flow", this.children.count(), span)) return false;
            for (let index: uint32 = 0; index < this.children.count(); index += 1) {
                if (writes.spent(this.children.at(index))) continue;
                if (failure === null) return abandon(span, syntax.span(this.root), reports);
                return failure.failures.protect(syntax, site, syntax.span(this.root), "Disposal", reports);
            }
        }
        for (let index = this.slots.count(); index !== 0; index -= 1) {
            const slot = this.slots.at(index - 1);
            if (slot.source.index() < boundary.index()) break;
            if (!reports.admitWork("flow", 1, span)) return false;
            if (!unspent(syntax, writes, slot)) continue;
            if (slot.kind === "MustFinish") {
                if (failure === null) return abandon(span, syntax.span(slot.source), reports);
                return failure.failures.protect(syntax, site, syntax.span(slot.source), "Disposal", reports);
            }
            if (writes.loans === null) continue;
            const need = this.interested.lookup(slot.source.index(), 0) === null ? "Cleanup" : "Value";
            if (!writes.loans.required(slot.source, need)) continue;
            if (operand !== null) {
                operand.retain(slot.source, need);
                continue;
            }
            const invalid = writes.loans.invalid(writes, slot.source, null, span, reports, need);
            if (reports.stopped()) return false;
            if (invalid === null) continue;
            return cleanupConflict(syntax, site, invalid, failure, reports);
        }
        return true;
    }

    suspend(syntax: Syntax, bindings: Bindings, headers: Headers, builder: mut<BodyBuilder>, owner: DeclarationId,
        writes: Initialization, site: NodeId, reports: mut<Reports>): boolean {
        if (!reports.admitWork("flow", this.slots.count(), syntax.span(site))) return false;
        for (let index: uint32 = 0; index < this.slots.count(); index += 1) {
            const slot = this.slots.at(index);
            if (!unspent(syntax, writes, slot)) continue;
            if (!checkTransfer(syntax, bindings, headers, builder, owner, writes, site, slot.source, slot.storage, reports)) return false;
            builder.continuations.retain(site, slot.source, "Binding");
        }
        return true;
    }
}

export function releaseFailure(syntax: Syntax, builder: mut<BodyBuilder>, locals: LocalFlow, site: NodeId,
    boundary: NodeId, reports: mut<Reports>, operand: mut<OperandExit> | null = null): boolean {
    const resources = locals.resources;
    const hole = locals.writes.holes.outstanding(boundary, syntax.span(site), reports);
    if (reports.stopped()) return false;
    if (hole !== null) return builder.failures.protect(syntax, site, hole, "Hole", reports);
    return resources === null || resources.check(syntax, locals.writes, boundary, site, reports, builder, operand);
}
