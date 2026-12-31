import { issueRESOURCE01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { wordPayload } from "../../signatures/inputs/atomic.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { InstanceId, InstanceKey } from "../../core/storage/key.js";
import {
    ArmPart,
    ElementsPart,
    ClassForm,
    ClassLayout,
    PlatformClass,
    Cleanup,
    type CleanupPart,
    Field,
    FieldDeclaration,
    FieldPart,
    hidden,
    laidOut,
    PayloadPart,
    RecordLayout,
    resource,
} from "../../core/storage/layout.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Run, ProgramPool } from "../../core/storage/run.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { sendable, shareable } from "../../names/declarations/standard.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { releaseFails, releaseOpen, Releases } from "../../signatures/relations/releases.js";
import { ClassHeader, FieldHeader } from "../../signatures/types/publication.js";
import { categoryOwner } from "../../source/facts.js";
import type { Items } from "../../source/items.js";
import type { Span } from "../../source/span.js";
import { explicitCopy, implicitCopy, offersCopy, supportsCopy } from "../../types/relations/relations.js";
import {
    kindBlock,
    kindUnsafeCell,
    kindWord,
    kindCallable,
    kindVoid,
    kindArray,
    kindNominal,
    kindRecord,
    kindUnion,
    grows,
    insideAt,
    kindAsyncSequence,
    produces,
} from "../../types/domains/domains.js";
import { declaredStep, namedStep } from "../../types/domains/steps.js";
import type { Types } from "../../types/formation/formation.js";
import { PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease } from "../../verify/state/evidence.js";
import type { ProgramRows } from "../rows/program.js";

// Release, loan reads and completion follow owned storage in the same containment graph.
class Reachable {
    private known: PairIndex;
    private pending: IdList<TypeRow>;

    constructor() {
        this.known = new PairIndex();
        this.pending = new IdList<TypeRow>();
    }

    // Set a boundary before adding its children. Both an already marked child and a
    // child discovered later must stop at this type. Zero reserves the unmarked entry.
    stop(this: mut<Reachable>, type: TypeId): void {
        if (this.known.insert(type.position, 0, 0) !== null) {
            throw new Error("Layout boundary added after propagation");
        }
    }

    mark(this: mut<Reachable>, type: TypeId): void {
        if (this.known.insert(type.position, 0, 1) === null) {
            this.pending.append(type);
        }
    }

    has(type: TypeId): boolean {
        const state = this.known.lookup(type.position, 0);
        return state !== null && state !== 0;
    }

    propagate(this: mut<Reachable>, positions: PairIndex, parents: List<IdList<TypeRow>>): void {
        while (this.pending.count() !== 0) {
            const type = this.pending.pop();
            const position = positions.lookup(type.position, 0);
            if (position === null) {
                throw new Error("Type is outside the layout closure");
            }
            const values = rowAt(parents, position);
            for (let i: uint32 = 0; i < values.count(); i += 1) {
                this.mark(values.at(i));
            }
        }
    }
}

// A type of a template whose values perhaps have to be finished. Neither a copyable value nor a Plain value can need a finish.
function undecided(headers: Headers, type: TypeId): boolean {
    return headers.types().arbitrary(type) && !offersCopy(headers.types(), type, explicitCopy);
}

// A type of a template whose values perhaps have a release, although nobody has to finish them.
function releasable(headers: Headers, type: TypeId): boolean {
    return (
        headers.types().arbitrary(type) && !undecided(headers, type) && !offersCopy(headers.types(), type, implicitCopy)
    );
}

// The id that a target gave to the declaration, or null.
export function externalId(bindings: Bindings, declaration: DeclarationId): string | null {
    const items: borrow<Items> = bindings.syntax().items;
    const symbol = bindings.boundNative(declaration);
    if (symbol !== null) {
        return items.binding(symbol).id;
    }
    const position = items.placed(bindings.definition(bindings.provider(declaration) ?? declaration).position);
    return position === null ? null : items.at(position).id;
}

// A closed layout and an uninstantiated signature must see the same declaration.
export function declarationForm(
    bindings: Bindings,
    owner: DeclarationId,
    header: ClassHeader,
    rows: mut<ProgramRows>,
): ClassForm {
    const known = rows.classDeclaration(owner);
    if (known !== null) {
        return known;
    }
    const rule = header.rule;
    const platform = rule === null ? null : new PlatformClass(rule.category, rule.device, rule.runtime);
    const form = new ClassForm(header.reference, platform, header.compares(), externalId(bindings, owner));
    rows.addForm(owner, form);
    return form;
}

// Follow all fields for layout. A cleanup reaches its containers only along owned fields.
export class Layouts {
    private readonly bindings: borrow<Bindings, bindings>;
    private expanded: uint32;
    private positions: PairIndex;
    private order: IdList<TypeRow>;
    private parents: List<IdList<TypeRow>>;
    // The same, but only where a value that has to be finished may be, and only where a template asks that for every type.
    private obliged: List<IdList<TypeRow>>;
    private undecided: List<IdList<TypeRow>>;
    private finishes: Reachable;
    private unknown: Reachable;
    private releases: Reachable;
    private reads: Reachable;
    private answers: Releases;
    // The types whose release can fail whatever the cleanup methods do, and those whose open parts decide it.
    private unreliable: PairIndex;
    private open: PairIndex;
    private conceals: Reachable;
    private owners: PairIndex;
    // Of the owners, those that have a copy all the same.
    private written: PairIndex;

    constructor(bindings: Bindings) {
        this.bindings = bindings;
        this.expanded = 0;
        this.positions = new PairIndex();
        this.order = new IdList<TypeRow>();
        this.parents = createList<IdList<TypeRow>>();
        this.obliged = createList<IdList<TypeRow>>();
        this.undecided = createList<IdList<TypeRow>>();
        this.finishes = new Reachable();
        this.unknown = new Reachable();
        this.releases = new Reachable();
        this.reads = new Reachable();
        this.answers = new Releases();
        this.unreliable = new PairIndex();
        this.open = new PairIndex();
        this.conceals = new Reachable();
        this.owners = new PairIndex();
        this.written = new PairIndex();
    }

    count(): uint32 {
        return this.order.count();
    }
    at(position: uint32): TypeId {
        return this.order.at(position);
    }
    hook(headers: Headers, type: TypeId): DeclarationId | null {
        const types = headers.types();
        return types.kind(type).same(kindNominal) ? headers.dropHook(types.nominalOwner(type)) : null;
    }

    terminal(declaration: DeclarationId): boolean {
        return this.bindings.hasFinishDecorator(declaration);
    }

    hooked(declaration: DeclarationId): boolean {
        return this.bindings.hasDropDecorator(declaration);
    }

    definition(declaration: DeclarationId): Span {
        return this.bindings.syntax().span(this.bindings.definition(declaration));
    }

    // Several owners can have it, and nobody knows the last one. So nobody can finish a value in it.
    shared(headers: Headers, type: TypeId): boolean {
        const types = headers.types();
        const kind = types.kind(type);
        if (kind.same(kindWord)) {
            return true;
        }
        if (!kind.same(kindNominal)) {
            return false;
        }
        const header = headers.at(types.nominalOwner(type));
        return is<ClassHeader>(header) && header.reference;
    }

    // Whether somebody has to finish the value or something in it, as far as the classes are known.
    owes(headers: Headers, type: TypeId): boolean {
        const types = headers.types();
        return (
            this.finishes.has(type) ||
            (types.kind(type).same(kindNominal) && headers.requiresFinish(types.nominalOwner(type)))
        );
    }

    duty(headers: Headers, type: TypeId): Duty {
        if (laidOut(headers.types().kind(type)) && this.positions.lookup(type.position, 0) === null) {
            throw new Error("The type has no layout yet");
        }
        if (this.owes(headers, type)) {
            return dutyFinish;
        }
        // An open owner keeps its possible release until its instance settles the duty.
        if (undecided(headers, type) || this.unknown.has(type)) {
            return dutyRelease;
        }
        if (this.releasesValue(type) || releasable(headers, type)) {
            return dutyRelease;
        }
        return this.owners.lookup(type.position, 0) === null ? dutyNothing : dutyPlain;
    }

    fieldCount(headers: Headers, type: TypeId): uint32 {
        const types = headers.types();
        if (types.kind(type).same(kindRecord)) {
            return types.argumentCount(type);
        }
        if (!types.kind(type).same(kindNominal)) {
            return 0;
        }
        return this.bindings.fieldCount(types.nominalOwner(type));
    }

    noSource(headers: Headers, type: TypeId, position: uint32): boolean {
        const types = headers.types();
        if (!types.kind(type).same(kindNominal)) {
            return false;
        }
        const owner = types.nominalOwner(type);
        const info = headers.at(this.bindings.fieldAt(owner, position));
        if (!is<FieldHeader>(info)) {
            throw new Error("Missing field header");
        }
        return info.noSource;
    }

    field(headers: Headers, type: TypeId, position: uint32): Field {
        const types: borrow<Types> = headers.types();
        if (types.kind(type).same(kindRecord)) {
            return new Field(
                null,
                namedStep(types.recordNames(type), position),
                types.fieldName(type, position),
                types.argument(type, position),
                types.fieldAccess(type, position),
            );
        }
        const owner = types.nominalOwner(type);
        const id = this.bindings.fieldAt(owner, position);
        const info = headers.at(id);
        if (!is<FieldHeader>(info)) {
            throw new Error("Missing field header");
        }
        const item = headers.component(type, id);
        if (item === null) {
            throw new Error("Missing closed field type");
        }
        const name = this.bindings.nameNode(id);
        const origin = new Origin(name, roleWritten);
        const declaration = new FieldDeclaration(origin, info.type, info.frozen, info.restricted);
        return new Field(
            declaration,
            declaredStep(id),
            spelling(this.bindings.syntax(), name),
            item,
            new PassingMode(info.access),
        );
    }

    // The platform releases a value of the class.
    private foreign(headers: Headers, type: TypeId): boolean {
        const header = headers.at(headers.types().nominalOwner(type));
        return is<ClassHeader>(header) && header.rule !== null && header.rule.category.same(categoryOwner);
    }

    // Stored arguments of a native handle contribute neither release nor cleanup loan reads.
    releasesValue(type: TypeId): boolean {
        return this.releases.has(type);
    }
    readsLoans(type: TypeId): boolean {
        return this.reads.has(type);
    }

    // Whether `x.clone()` is allowed for a value of the type.
    copies(type: TypeId): boolean {
        return this.owners.lookup(type.position, 0) === null || this.written.lookup(type.position, 0) !== null;
    }

    failing(type: TypeId): boolean {
        return this.unreliable.lookup(type.position, 0) !== null;
    }
    doubtful(type: TypeId): boolean {
        return this.open.lookup(type.position, 0) !== null;
    }
    concealing(type: TypeId): boolean {
        return this.conceals.has(type);
    }

    markReader(this: mut<Layouts>, type: TypeId): void {
        this.reads.mark(type);
    }

    include(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        if (this.positions.lookup(type.position, 0) !== null) {
            return;
        }
        const release = this.answers.of(headers, this.bindings, type);
        if (release.same(releaseFails)) {
            this.unreliable.insert(type.position, 0, 0);
        } else if (release.same(releaseOpen)) {
            this.open.insert(type.position, 0, 0);
        }
        if (!laidOut(headers.types().kind(type))) {
            return;
        }
        this.positions.insert(type.position, 0, this.order.count());
        this.order.append(type);
        appendRow(this.parents, new IdList<TypeRow>());
        appendRow(this.obliged, new IdList<TypeRow>());
        appendRow(this.undecided, new IdList<TypeRow>());
    }

    private contain(this: mut<Layouts>, headers: Headers, type: TypeId, child: TypeId): void {
        this.include(headers, child);
        // Nobody can finish an element of a list or a value in a map. Verify asks for it where a list is made or filled.
        // An async sequence holds no item between requests. The step checks the open request.
        const kind = headers.types().kind(type);
        const passes = !this.shared(headers, type) && !grows(kind) && !kind.same(kindAsyncSequence);
        const asks = passes && !produces(kind);
        if (passes && this.owes(headers, child)) {
            this.finishes.mark(type);
        }
        if (asks && undecided(headers, child)) {
            this.unknown.mark(type);
        }
        if (releasable(headers, child)) {
            this.releases.mark(type);
        }
        const position = this.positions.lookup(child.position, 0);
        if (position === null) {
            return;
        }
        if (passes) {
            editRow(this.obliged, position).append(type);
        }
        if (asks) {
            editRow(this.undecided, position).append(type);
        }
        editRow(this.parents, position).append(type);
        if (this.releases.has(child)) {
            this.releases.mark(type);
        }
        if (this.reads.has(child)) {
            this.reads.mark(type);
        }
        if (asks && this.unknown.has(child)) {
            this.unknown.mark(type);
        }
        if (this.conceals.has(child)) {
            this.conceals.mark(type);
        }
    }

    // Shared storage, a lock, a task or a sequence. Its release does something even if the payload has none.
    private resource(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        const types = headers.types();
        const kind = types.kind(type);
        const payload = types.argument(type, 0);
        this.releases.mark(type);
        // The raw owner must leave a block empty. Only an explicit End runs an element cleanup.
        if (kind.same(kindBlock)) {
            this.include(headers, payload);
        } else {
            this.contain(headers, type, payload);
        }
    }

    // A target needs the layout even for arguments used only for identity.
    private mention(this: mut<Layouts>, headers: Headers, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        const types = headers.types();
        const signature = types.kind(type).same(kindCallable);
        const count = signature ? types.parameterCount(type) : types.argumentCount(type);
        if (!reports.admitWork(chargePublication, count + 1, site)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const part = signature ? types.parameterType(type, slot) : types.argument(type, slot);
            const storage = types.hiddenArgument(type, slot);
            if (storage !== null && storage.holds() && !types.kind(part).same(kindVoid)) {
                this.contain(headers, type, part);
            } else {
                this.include(headers, part);
            }
        }
        if (signature) {
            this.include(headers, types.resultType(type));
        }
        return true;
    }

    // Owners and arguments belong to the application even when its signature and body omit them.
    application(this: mut<Layouts>, headers: Headers, key: InstanceKey): void {
        if (key.owner !== null) {
            this.include(headers, key.owner);
        }
        for (let slot: uint32 = 0; slot < key.actuals.count; slot += 1) {
            this.include(headers, headers.types().argument(key.actuals, slot));
        }
    }

    // The same for a declared function, whose type no value has to have.
    signature(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        const types = headers.types();
        for (let slot: uint32 = 0; slot < types.parameterCount(type); slot += 1) {
            this.include(headers, types.parameterType(type, slot));
        }
        this.include(headers, types.resultType(type));
    }

    siteOf(headers: Headers, type: TypeId, other: Span): Span {
        if (!headers.types().kind(type).same(kindNominal)) {
            return other;
        }
        return this.bindings.syntax().span(this.bindings.nameNode(headers.types().nominalOwner(type)));
    }

    // Complete the fields before projecting loan paths. A published layout already has all its components.
    components(
        this: mut<Layouts>,
        headers: mut<Headers>,
        other: Span,
        published: ProgramRows | null,
        reports: mut<Reports>,
    ): boolean {
        while (this.expanded < this.count()) {
            const type = this.at(this.expanded);
            this.expanded += 1;
            if (published !== null && published.hasEvidence(type)) {
                continue;
            }
            const site = this.siteOf(headers, type, other);
            if (!this.expand(headers, type, site, reports) || !this.paid(site, reports)) {
                return false;
            }
        }
        return true;
    }

    private expand(
        this: mut<Layouts>,
        headers: mut<Headers>,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const types = headers.types();
        const kind = types.kind(type);
        if (kind.same(kindWord) && !wordPayload(this.bindings, types, types.argument(type, 0), false)) {
            reports.report(
                Finding.hinted(issueRESOURCE01, site, null, "A word requires an integer, boolean or native pointer."),
            );
            return false;
        }
        if (!supportsCopy(types, type, implicitCopy, reports, site)) {
            this.owners.insert(type.position, 0, 0);
            if (supportsCopy(types, type, explicitCopy, reports, site)) {
                this.written.insert(type.position, 0, 0);
            }
        }
        if (reports.stopped()) {
            return false;
        }
        if (hidden(kind)) {
            // Only the value knows what it owns.
            this.releases.mark(type);
            const contract = types.at(type).contract;
            if (contract === null || (!contract.sends && !contract.shares)) {
                this.conceals.mark(type);
            }
            return this.mention(headers, type, site, reports);
        }
        if (resource(kind)) {
            this.resource(headers, type);
            return reports.admitWork(chargePublication, 1, site);
        }
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            const count = types.partCount(type);
            if (!reports.admitWork(chargePublication, count, site)) {
                return false;
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                const part = types.part(type, i);
                if (kind.same(kindRecord) && !types.fieldAccess(type, i).owned()) {
                    this.include(headers, part);
                } else {
                    this.contain(headers, type, part);
                }
            }
            return true;
        }
        if (kind.same(kindArray)) {
            if (!reports.admitWork(chargePublication, 1, site)) {
                return false;
            }
            const element = types.argument(type, 0);
            if (types.emptyExtent(types.extent(type))) {
                this.include(headers, element);
            } else {
                this.contain(headers, type, element);
            }
            return true;
        }
        const at = insideAt(kind);
        if (at !== null) {
            const element = types.argument(type, at);
            if (grows(kind)) {
                this.contain(headers, type, element);
            } else {
                this.include(headers, element);
            }
            return reports.admitWork(chargePublication, 1, site);
        }
        return this.expandFields(headers, type, site, reports);
    }

    private expandFields(
        this: mut<Layouts>,
        headers: mut<Headers>,
        type: TypeId,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        const header = headers.at(headers.types().nominalOwner(type));
        if (is<ClassHeader>(header) && header.rule !== null && header.rule.handle()) {
            // The handle names storage. Only taking an owner out transfers cleanup to the caller.
            this.releases.stop(type);
            this.reads.stop(type);
        }
        const count = this.fieldCount(headers, type);
        if (!reports.admitWork(chargePublication, count, site) || !this.mention(headers, type, site, reports)) {
            return false;
        }
        if (this.hook(headers, type) !== null) {
            this.releases.mark(type);
        }
        // Nobody knows which loans the platform reads there.
        if (this.foreign(headers, type)) {
            this.releases.mark(type);
            this.reads.mark(type);
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const id = this.bindings.fieldAt(headers.types().nominalOwner(type), slot);
            if (headers.resolveComponent(this.bindings, type, id, site, reports) === null) {
                return false;
            }
            const field = this.field(headers, type, slot);
            if (field.content.owned()) {
                this.contain(headers, type, field.type);
            } else {
                this.include(headers, field.type);
            }
        }
        return true;
    }

    // Pays for the questions about releases since the last time.
    private paid(this: mut<Layouts>, site: Span, reports: mut<Reports>): boolean {
        const work = this.answers.work;
        this.answers.work = 0;
        return work === 0 || reports.admitWork(chargePublication, work, site);
    }

    propagate(this: mut<Layouts>): void {
        this.finishes.propagate(this.positions, this.obliged);
        this.unknown.propagate(this.positions, this.undecided);
        this.releases.propagate(this.positions, this.parents);
        this.reads.propagate(this.positions, this.parents);
        this.conceals.propagate(this.positions, this.parents);
    }

    // The fields in their order. `parts` gets those that have a release, the last one first.
    private fields(
        headers: Headers,
        type: TypeId,
        parts: mut<IdList<CleanupPart>>,
        ends: boolean,
        rows: mut<ProgramRows>,
    ): Run<Field, ProgramPool> {
        let fields = new IdList<Field>();
        for (let position: uint32 = 0; position < this.fieldCount(headers, type); position += 1) {
            const field = this.field(headers, type, position);
            fields.append(rows.fields.add(field));
            if (ends && field.content.owned() && this.releasesValue(field.type)) {
                parts.append(rows.parts.add(new FieldPart(position, field.type)));
            }
        }
        parts.reverse();
        return rows.pool.run(fields);
    }

    private publishRecord(headers: Headers, type: TypeId, ends: boolean, rows: mut<ProgramRows>): void {
        let parts = new IdList<CleanupPart>();
        const fields = this.fields(headers, type, parts, ends, rows);
        rows.addRecord(new RecordLayout(type, fields));
        if (!ends || !this.releasesValue(type)) {
            return;
        }
        const cleanup = new Cleanup(type, null, rows.pool.run(parts));
        rows.addCleanup(cleanup);
    }

    publish(headers: Headers, type: TypeId, hook: InstanceId | null, ends: boolean, rows: mut<ProgramRows>): void {
        if (this.positions.lookup(type.position, 0) === null) {
            throw new Error("Unrequested layout");
        }
        rows.addEvidence(type, this.copies(type), this.owners.lookup(type.position, 0) === null);
        const types = headers.types();
        const kind = types.kind(type);
        if (kind.same(kindRecord)) {
            this.publishRecord(headers, type, ends, rows);
            return;
        }
        if (!kind.same(kindNominal)) {
            if (!ends || !this.releasesValue(type)) {
                return;
            }
            let parts = new IdList<CleanupPart>();
            const at = kind.same(kindBlock) || kind.same(kindUnsafeCell) ? null : insideAt(kind);
            if (at !== null) {
                parts.append(rows.parts.add(new ElementsPart(types.argument(type, at))));
            } else if (kind.same(kindUnion)) {
                for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
                    const arm = types.alternative(type, i);
                    if (this.releasesValue(arm)) {
                        parts.append(rows.parts.add(new ArmPart(arm)));
                    }
                }
            } else if (kind.same(kindUnsafeCell)) {
                const payload = types.argument(type, 0);
                if (this.releasesValue(payload)) {
                    parts.append(rows.parts.add(new PayloadPart(payload)));
                }
            }
            const cleanup = new Cleanup(type, null, rows.pool.run(parts));
            rows.addCleanup(cleanup);
            return;
        }
        const owner = types.nominalOwner(type);
        const header = headers.at(owner);
        if (!is<ClassHeader>(header)) {
            throw new Error("Missing layout header");
        }
        const name = this.bindings.nameNode(owner);
        const origin = new Origin(name, roleWritten);
        const text = spelling(this.bindings.syntax(), name);
        let parts = new IdList<CleanupPart>();
        const fields = this.fields(headers, type, parts, ends, rows);
        const form = declarationForm(this.bindings, owner, header, rows);
        if (header.rule !== null) {
            rows.nativeArguments(types, owner, types.actuals(type));
        }
        if (!types.open(type)) {
            if (types.bounds.statesThread(owner, sendable)) {
                rows.requestBound(type, sendable);
            }
            if (types.bounds.statesThread(owner, shareable)) {
                rows.requestBound(type, shareable);
            }
        }
        let layout = new ClassLayout(origin, type, text, form, fields);
        layout.requiresFinish = headers.requiresFinish(owner);
        rows.addClass(layout);
        if (ends && this.releasesValue(type)) {
            const cleanup = new Cleanup(type, hook, rows.pool.run(parts));
            rows.addCleanup(cleanup);
        }
    }
}
