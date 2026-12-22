import { legacyFieldType, legacyKind, formField } from "../syntax/legacy.js";
import { IdList } from "../base/id-list.js";
import { chargeStorage } from "../diagnostics/dimensions.js";
import { issueORIGIN02, issueFINISH02 } from "../diagnostics/codes.js";
import { kindApplication, kindCallable, kindError, kindFixedArray, kindGuard, kindInterface, kindMutex, kindNominal,
    kindSequence, kindShared, kindTask, kindUnion, kindVariable, kindWeak } from "../model/type-kinds.js";
import type { Bindings } from "../binding/scopes.js";
import { type DeclarationId } from "../names/declaration.js";
import { type TypeId, type TypeDomain } from "../base/ids.js";
import { type NodeId } from "../syntax/node.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { type TypeList } from "../types/type-rows.js";
import type { Substitutions } from "../types/substitution.js";

export class ReleaseRole implements ImplicitlyCopyable {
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
export const temporaryRelease = new ReleaseRole(1);
export const installationRelease = new ReleaseRole(2);
export const overwriteRelease = new ReleaseRole(3);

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

export const automaticRelease = new ReleaseDuty(0);
export const guardRelease = new ReleaseDuty(1);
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
        this.inline = new IdList<TypeDomain>();
        this.persistent = new IdList<TypeDomain>();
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
    private trivial: PairIndex | null;
    private readonly scalar: StorageProfile;
    private hooks: HookTable | null;
    private effectsByType: List<ReleaseEffects>;

    constructor() {
        this.positions = new PairIndex();
        this.profiles = createList<StorageProfile>();
        this.trivial = null;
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
        let candidates: TypeList | null = null;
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
            if (seen.insert(type.position, contingent ? 1 : 0, 0) !== null) continue;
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
                if (this.trivial !== null && this.trivial.lookup(type.position, 0) !== null) continue;
                if (!detached && !contingent && duty === null && !headers.types().open(type)) {
                    if (candidates === null) candidates = new IdList<TypeDomain>();
                    candidates.append(type);
                }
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
                for (let index = owner.position + 1; index < end && syntax.belongsTo(index, owner.position); index += 1) {
                    if (!reports.admitWork(chargeStorage, 1, site)) return null;
                    const field = syntax.definition(index);
                    if (!legacyKind(syntax, field).same(formField)) continue;
                    if (!headers.loanAccess(bindings, legacyFieldType(syntax, field)).value()) {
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
        // Every inline child of a wholly trivial graph is also trivial.
        // Publish the proof only after a complete traversal. Reuse it for
        // later roots that share the same concrete fields.
        if (candidates !== null && duty === null && !mandatory && !borrows && !possible && !usesLoans) {
            if (this.trivial === null) this.trivial = new PairIndex();
            for (let index: uint32 = 0; index < candidates.count(); index += 1) {
                this.trivial.insert(candidates.at(index).position, 0, 0);
            }
        }
        return new StorageProfile(duty, mandatory, borrows, possible, usesLoans);
    }

    effects(this: mut<Releases>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, substitutions: mut<Substitutions>,
        type: TypeId, site: NodeId, reports: mut<Reports>): ReleaseEffects | null {
        const existing = this.positions.lookup(type.position, 1);
        if (existing !== null) return rowAt(this.effectsByType, existing);
        if (this.classify(syntax, bindings, headers, substitutions, type, site, true, reports) === null) {
            if (this.hooks !== null) this.hooks.discard();
            return null;
        }
        const effects = this.hookTable().finish();
        this.positions.insert(type.position, 1, rowCount(this.effectsByType));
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
            reports.report(Finding.plain(issueORIGIN02, syntax.span(source), site));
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
        const prior = this.positions.lookup(storage.position, 0);
        if (prior !== null) return rowAt(this.profiles, prior);
        const profile = this.classify(syntax, bindings, headers, substitutions, storage, site, false, reports);
        if (profile !== null) {
            this.positions.insert(storage.position, 0, rowCount(this.profiles));
            appendRow(this.profiles, profile);
        }
        return profile;
    }
}

export function abandon(site: Span, source: Span, reports: mut<Reports>): boolean {
    reports.report(Finding.plain(issueFINISH02, site, source));
    return false;
}
