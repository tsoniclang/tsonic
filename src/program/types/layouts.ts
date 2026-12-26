import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { InstanceId } from "../../core/storage/key.js";
import { ArmPart, ElementsPart, ClassForm, ClassLayout, Cleanup, type CleanupPart, Field, FieldPart, hidden, InterfaceLayout, laidOut, PayloadPart, RecordLayout, Requirement, resource } from "../../core/storage/layout.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Run } from "../../core/storage/run.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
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
import { type Kind, kindApplication, kindAtomic, kindCallable, kindArray, kindGuard, kindInterface, kindMutex, kindNominal,
    kindShared, kindRecord, kindUnion, kindVariable, kindWeak, grows, insideAt, kindMap, produces } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { ownedPassing, PassingMode, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease } from "../../verify/state/evidence.js";
import { requirements } from "../projection/deliveries.js";
import type { ProgramRows } from "../rows/program.js";

// Release, loan reads and completion follow owned storage in the same containment graph.
class Reachable {
    private known: PairIndex;
    private pending: IdList<TypeRow>;

    constructor() {
        this.known = new PairIndex();
        this.pending = new IdList<TypeRow>();
    }

    mark(this: mut<Reachable>, type: TypeId): void {
        if (this.known.insert(type.position, 0, type.position) === null) this.pending.append(type);
    }

    has(type: TypeId): boolean { return this.known.lookup(type.position, 0) !== null; }

    propagate(this: mut<Reachable>, positions: PairIndex, parents: List<IdList<TypeRow>>): void {
        while (this.pending.count() !== 0) {
            const type = this.pending.pop();
            const position = positions.lookup(type.position, 0);
            if (position === null) throw new Error("Type is outside the layout closure");
            const values = rowAt(parents, position);
            for (let i: uint32 = 0; i < values.count(); i += 1) this.mark(values.at(i));
        }
    }
}

function open(kind: Kind): boolean { return kind.same(kindVariable) || kind.same(kindApplication); }

// A type of a template whose values perhaps have to be finished. A value that can be copied never has to be.
function undecided(headers: Headers, type: TypeId): boolean {
    return open(headers.types().kind(type)) && !offersCopy(headers.types(), type, explicitCopy);
}

// A type of a template whose values perhaps have a release, although nobody has to finish them.
function releasable(headers: Headers, type: TypeId): boolean {
    return open(headers.types().kind(type)) && !undecided(headers, type) && !offersCopy(headers.types(), type, implicitCopy);
}

// Follow all fields for layout. A cleanup reaches its containers only along owned fields.
export class Layouts {
    private readonly bindings: borrow<Bindings, bindings>;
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

    count(): uint32 { return this.order.count(); }
    at(position: uint32): TypeId { return this.order.at(position); }
    hook(headers: Headers, type: TypeId): DeclarationId | null {
        const types = headers.types();
        return types.kind(type).same(kindNominal) ? headers.dropHook(types.nominalOwner(type)) : null;
    }

    terminal(declaration: DeclarationId): boolean {
        const decorator = this.bindings.decorator(declaration);
        return decorator !== null && decorator.isFinishDecorator();
    }

    hooked(declaration: DeclarationId): boolean {
        const decorator = this.bindings.decorator(declaration);
        return decorator !== null && decorator.isDropDecorator();
    }

    definition(declaration: DeclarationId): Span {
        return this.bindings.syntax().span(this.bindings.definition(declaration));
    }

    // Several owners can have it, and nobody knows the last one. So nobody can finish a value in it.
    shared(headers: Headers, type: TypeId): boolean {
        const types = headers.types();
        const kind = types.kind(type);
        if (kind.same(kindShared) || kind.same(kindMutex) || kind.same(kindAtomic)) return true;
        if (!kind.same(kindNominal)) return false;
        const header = headers.at(types.nominalOwner(type));
        return is<ClassHeader>(header) && header.reference;
    }

    // Whether somebody has to finish the value or something in it, as far as the classes are known.
    owes(headers: Headers, type: TypeId): boolean {
        const types = headers.types();
        return this.finishes.has(type) || (types.kind(type).same(kindNominal) && headers.requiresFinish(types.nominalOwner(type)));
    }

    duty(headers: Headers, type: TypeId): Duty {
        if (laidOut(headers.types().kind(type)) && this.positions.lookup(type.position, 0) === null) throw new Error("The type has no layout yet");
        if (this.owes(headers, type) || undecided(headers, type) || this.unknown.has(type)) return dutyFinish;
        if (this.releasesValue(type) || releasable(headers, type)) return dutyRelease;
        return this.owners.lookup(type.position, 0) === null ? dutyNothing : dutyPlain;
    }

    // The id that a target gave to the declaration, or null.
    private external(declaration: DeclarationId): string | null {
        const items: borrow<Items> = this.bindings.syntax().items;
        const position = items.placed(this.bindings.definition(declaration).position);
        return position === null ? null : items.at(position).id;
    }

    fieldCount(headers: Headers, type: TypeId): uint32 {
        const types = headers.types();
        if (types.kind(type).same(kindRecord)) return types.argumentCount(type);
        if (!types.kind(type).same(kindNominal)) return 0;
        return this.bindings.fieldCount(types.nominalOwner(type));
    }

    field(headers: Headers, type: TypeId, position: uint32): Field {
        const types: borrow<Types> = headers.types();
        if (types.kind(type).same(kindRecord)) {
            return new Field(null, types.fieldName(type, position), types.argument(type, position), ownedPassing, false);
        }
        const owner = types.nominalOwner(type);
        const id = this.bindings.fieldAt(owner, position);
        const info = headers.at(id);
        if (!is<FieldHeader>(info)) throw new Error("Missing field header");
        const item = headers.component(type, id);
        if (item === null) throw new Error("Missing closed field type");
        const name = this.bindings.nameNode(id);
        const origin = new Origin(name, roleWritten);
        return new Field(origin, spelling(this.bindings.syntax(), name), item, new PassingMode(info.access), info.frozen);
    }

    // The platform releases a value of the class.
    private foreign(headers: Headers, type: TypeId): boolean {
        const header = headers.at(headers.types().nominalOwner(type));
        return is<ClassHeader>(header) && header.rule !== null && header.rule.category.same(categoryOwner);
    }

    releasesValue(type: TypeId): boolean { return this.releases.has(type); }
    readsLoans(type: TypeId): boolean { return this.reads.has(type); }

    // Whether `copy(x)` is allowed for a value of the type.
    copies(type: TypeId): boolean {
        return this.owners.lookup(type.position, 0) === null || this.written.lookup(type.position, 0) !== null;
    }

    failing(type: TypeId): boolean { return this.unreliable.lookup(type.position, 0) !== null; }
    doubtful(type: TypeId): boolean { return this.open.lookup(type.position, 0) !== null; }
    concealing(type: TypeId): boolean { return this.conceals.has(type); }

    markReader(this: mut<Layouts>, type: TypeId): void { this.reads.mark(type); }

    include(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        if (this.positions.lookup(type.position, 0) !== null) return;
        const release = this.answers.of(headers, this.bindings, type);
        if (release.same(releaseFails)) this.unreliable.insert(type.position, 0, 0);
        else if (release.same(releaseOpen)) this.open.insert(type.position, 0, 0);
        if (!laidOut(headers.types().kind(type))) return;
        this.positions.insert(type.position, 0, this.order.count());
        this.order.append(type);
        appendRow(this.parents, new IdList<TypeRow>());
        appendRow(this.obliged, new IdList<TypeRow>());
        appendRow(this.undecided, new IdList<TypeRow>());
    }

    private contain(this: mut<Layouts>, headers: Headers, type: TypeId, child: TypeId): void {
        this.include(headers, child);
        // Nobody can finish an element of a list or a value in a map. Verify asks for it where a list is made or filled.
        const passes = !this.shared(headers, type) && !grows(headers.types().kind(type));
        const asks = passes && !produces(headers.types().kind(type));
        if (passes && this.owes(headers, child)) this.finishes.mark(type);
        if (asks && undecided(headers, child)) this.unknown.mark(type);
        if (releasable(headers, child)) this.releases.mark(type);
        const position = this.positions.lookup(child.position, 0);
        if (position === null) return;
        if (passes) editRow(this.obliged, position).append(type);
        if (asks) editRow(this.undecided, position).append(type);
        editRow(this.parents, position).append(type);
        if (this.releases.has(child)) this.releases.mark(type);
        if (this.reads.has(child)) this.reads.mark(type);
        if (asks && this.unknown.has(child)) this.unknown.mark(type);
        if (this.conceals.has(child)) this.conceals.mark(type);
    }

    // Shared storage, a lock, a task or a sequence. Its release does something even if the payload has none.
    private resource(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        const types = headers.types();
        const kind = types.kind(type);
        const payload = types.argument(type, 0);
        this.releases.mark(type);
        if (kind.same(kindWeak) || kind.same(kindGuard)) this.include(headers, payload);
        else this.contain(headers, type, payload);
    }

    // Types that a function type or the arguments of a type only name. A target writes them, so they have a layout too.
    private mention(this: mut<Layouts>, headers: Headers, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        const types = headers.types();
        const signature = types.kind(type).same(kindCallable);
        const count = signature ? types.parameterCount(type) : types.argumentCount(type);
        if (!reports.admitWork(chargePublication, count + 1, site)) return false;
        for (let slot: uint32 = 0; slot < count; slot += 1) this.include(headers, signature ? types.parameterType(type, slot) : types.argument(type, slot));
        if (signature) this.include(headers, types.resultType(type));
        return true;
    }

    // The same for a declared function, whose type no value has to have.
    signature(this: mut<Layouts>, headers: Headers, type: TypeId): void {
        const types = headers.types();
        for (let slot: uint32 = 0; slot < types.parameterCount(type); slot += 1) this.include(headers, types.parameterType(type, slot));
        this.include(headers, types.resultType(type));
    }

    expand(this: mut<Layouts>, headers: mut<Headers>, type: TypeId, site: Span, reports: mut<Reports>): boolean {
        const types = headers.types();
        const kind = types.kind(type);
        if (!supportsCopy(types, type, implicitCopy, reports, site)) {
            this.owners.insert(type.position, 0, 0);
            if (supportsCopy(types, type, explicitCopy, reports, site)) this.written.insert(type.position, 0, 0);
        }
        if (reports.stopped()) return false;
        if (hidden(kind)) {
            // Only the value knows what it owns.
            this.releases.mark(type);
            this.conceals.mark(type);
            return this.mention(headers, type, site, reports);
        }
        if (resource(kind)) {
            this.resource(headers, type);
            return reports.admitWork(chargePublication, 1, site);
        }
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            const count = types.partCount(type);
            if (!reports.admitWork(chargePublication, count, site)) return false;
            for (let i: uint32 = 0; i < count; i += 1) this.contain(headers, type, types.part(type, i));
            return true;
        }
        if (kind.same(kindArray)) {
            if (!reports.admitWork(chargePublication, 1, site)) return false;
            const element = types.argument(type, 0);
            if (types.emptyExtent(types.extent(type))) this.include(headers, element);
            else this.contain(headers, type, element);
            return true;
        }
        const at = insideAt(kind);
        if (at !== null) {
            const element = types.argument(type, at);
            if (kind.same(kindMap)) this.include(headers, types.argument(type, 0));
            if (grows(kind)) this.contain(headers, type, element);
            else this.include(headers, element);
            return reports.admitWork(chargePublication, 1, site);
        }
        const count = this.fieldCount(headers, type);
        if (!reports.admitWork(chargePublication, count, site) || !this.mention(headers, type, site, reports)) return false;
        if (this.hook(headers, type) !== null) this.releases.mark(type);
        // Nobody knows which loans the platform reads there.
        if (this.foreign(headers, type)) {
            this.releases.mark(type);
            this.reads.mark(type);
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            const id = this.bindings.fieldAt(headers.types().nominalOwner(type), slot);
            if (headers.resolveComponent(type, id, site, reports) === null) return false;
            const field = this.field(headers, type, slot);
            if (field.content.owned()) this.contain(headers, type, field.type);
            else this.include(headers, field.type);
        }
        return true;
    }

    // Pays for the questions about releases since the last time.
    paid(this: mut<Layouts>, site: Span, reports: mut<Reports>): boolean {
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
    private fields(headers: Headers, type: TypeId, parts: mut<IdList<CleanupPart>>, rows: mut<ProgramRows>): Run<Field> {
        let fields = new IdList<Field>();
        for (let position: uint32 = 0; position < this.fieldCount(headers, type); position += 1) {
            const field = this.field(headers, type, position);
            fields.append(rows.fields.add(field));
            if (field.content.owned() && this.releasesValue(field.type)) {
                parts.append(rows.parts.add(new FieldPart(position, field.type)));
            }
        }
        parts.reverse();
        return rows.pool.run(fields);
    }

    private publishRecord(headers: Headers, type: TypeId, rows: mut<ProgramRows>): void {
        let parts = new IdList<CleanupPart>();
        const fields = this.fields(headers, type, parts, rows);
        rows.addRecord(new RecordLayout(type, fields));
        if (!this.releasesValue(type)) return;
        const cleanup = new Cleanup(type, null, rows.pool.run(parts));
        rows.addCleanup(cleanup);
    }

    publish(headers: Headers, type: TypeId, hook: InstanceId | null, rows: mut<ProgramRows>): void {
        const types = headers.types();
        const kind = types.kind(type);
        if (kind.same(kindInterface)) {
            const owner = types.nominalOwner(type);
            const name = this.bindings.nameNode(owner);
            const text = spelling(this.bindings.syntax(), name);
            const members = requirements(this.bindings, owner);
            let functions = new IdList<Requirement>();
            for (let slot: uint32 = 0; slot < members.count(); slot += 1) functions.append(rows.requirements.add(new Requirement(this.external(members.at(slot)))));
            const run = rows.pool.run(functions);
            rows.addInterface(new InterfaceLayout(new Origin(name, roleWritten), type, text, this.external(owner), run));
        }
        if (kind.same(kindRecord)) {
            this.publishRecord(headers, type, rows);
            return;
        }
        if (!kind.same(kindNominal)) {
            if (!this.releasesValue(type)) return;
            let parts = new IdList<CleanupPart>();
            const at = insideAt(kind);
            if (at !== null) {
                parts.append(rows.parts.add(new ElementsPart(types.argument(type, at))));
            } else if (kind.same(kindUnion)) {
                for (let i: uint32 = 0; i < types.alternativeCount(type); i += 1) {
                    const arm = types.alternative(type, i);
                    if (this.releasesValue(arm)) parts.append(rows.parts.add(new ArmPart(arm)));
                }
            } else if (kind.same(kindShared) || kind.same(kindMutex)) {
                const payload = types.argument(type, 0);
                if (this.releasesValue(payload)) parts.append(rows.parts.add(new PayloadPart(payload)));
            }
            const cleanup = new Cleanup(type, null, rows.pool.run(parts));
            rows.addCleanup(cleanup);
            return;
        }
        const owner = types.nominalOwner(type);
        const header = headers.at(owner);
        if (!is<ClassHeader>(header)) throw new Error("Missing layout header");
        const name = this.bindings.nameNode(owner);
        const origin = new Origin(name, roleWritten);
        const text = spelling(this.bindings.syntax(), name);
        let parts = new IdList<CleanupPart>();
        const fields = this.fields(headers, type, parts, rows);
        const category = header.rule === null ? null : header.rule.category;
        const form = new ClassForm(header.reference, category, header.compares(), this.external(owner),
            header.rule !== null && header.rule.device, header.rule !== null && header.rule.encoded,
            header.rule === null ? null : header.rule.deviceFeature);
        const layout = new ClassLayout(origin, type, text, form, fields);
        rows.addClass(layout);
        if (this.releasesValue(type)) {
            const cleanup = new Cleanup(type, hook, rows.pool.run(parts));
            rows.addCleanup(cleanup);
        }
    }
}
