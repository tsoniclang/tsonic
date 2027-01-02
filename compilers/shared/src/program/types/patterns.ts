import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import type { RecordNames } from "../../types/domains/steps.js";
import type { InstanceKey, ClosureKey } from "../../core/storage/key.js";
import type { Field } from "../../core/storage/layout.js";
import type { Slot } from "../../core/storage/slot.js";
import { move, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindCallable, kindUnion, kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { sameConvention } from "../../types/relations/relations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { ProgramRows } from "../rows/program.js";
import { arm, argumentsOf, declared, variables } from "../rows/patterns.js";

export class Images {
    private readonly types: borrow<Types, types>;
    private pairs: PairIndex;

    constructor(types: Types) {
        this.types = types;
        this.pairs = new PairIndex();
    }

    add(this: mut<Images>, source: TypeId | null, closed: TypeId): void {
        if (source === null || !this.types.open(source)) {
            return;
        }
        const kind = this.types.kind(source);
        if (!kind.same(this.types.kind(closed))) {
            return;
        }
        if (kind.same(kindUnion)) {
            this.include(source, closed);
            return;
        }
        if (kind.same(kindCallable)) {
            if (sameConvention(this.types, source, closed)) {
                for (let i: uint32 = 0; i < this.types.parameterCount(source); i += 1) {
                    const left = this.types.parameterType(source, i);
                    const right = this.types.parameterType(closed, i);
                    this.add(left, right);
                }
                const left = this.types.resultType(source);
                const right = this.types.resultType(closed);
                this.add(left, right);
            }
            return;
        }
        if (kind.same(kindRecord)) {
            if (
                this.types.recordNames(source).set !== this.types.recordNames(closed).set ||
                !this.pair(source, closed)
            ) {
                return;
            }
        }
        if (
            (!kind.library() && !kind.same(kindNominal) && !kind.same(kindRecord)) ||
            (kind.same(kindNominal) && !this.types.nominalOwner(source).same(this.types.nominalOwner(closed))) ||
            this.types.argumentCount(source) !== this.types.argumentCount(closed)
        ) {
            return;
        }
        for (let i: uint32 = 0; i < this.types.argumentCount(source); i += 1) {
            const left = this.types.argument(source, i);
            const right = this.types.argument(closed, i);
            this.add(left, right);
        }
    }

    private pair(this: mut<Images>, source: TypeId, closed: TypeId): boolean {
        if (this.pairs.insert(source.position, closed.position, 0) !== null) {
            return false;
        }
        const alias = declared(this.types, source);
        if (alias !== null && !alias.template.same(source)) {
            this.add(alias.template, source);
        }
        return true;
    }

    private include(this: mut<Images>, source: TypeId, closed: TypeId): void {
        const count = this.types.memberCount(source);
        if (count !== this.types.memberCount(closed) || this.pairs.lookup(source.position, closed.position) !== null) {
            return;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const item = this.types.member(source, i);
            const chosen = arm(this.types, closed, item);
            const original = chosen === null ? null : arm(this.types, source, chosen);
            if (original === null || !original.same(item)) {
                return;
            }
        }
        this.pair(source, closed);
        for (let i: uint32 = 0; i < count; i += 1) {
            const item = this.types.member(source, i);
            const chosen = arm(this.types, closed, item);
            if (chosen !== null) {
                this.add(item, chosen);
            }
        }
        if (count > 2) {
            const left = this.types.withoutAbsence(source);
            const right = this.types.withoutAbsence(closed);
            if (!source.same(left) && !closed.same(right)) {
                this.add(left, right);
            }
        }
    }

    private pattern(source: TypeId): TypeId {
        const alias = declared(this.types, source);
        return alias === null ? source : alias.template;
    }

    private covers(source: TypeId, image: TypeId): boolean {
        const pattern = this.pattern(source);
        let matches = new PairIndex();
        return argumentsOf(this.types, pattern, image, matches);
    }

    // A strictly more general source wins. Among incomparable candidates
    // either may stand until a covering one is encountered. Validate the
    // final choice against the entire component before publishing it.
    private prefer(source: TypeId, prior: TypeId): boolean {
        if (source.same(prior) || !this.covers(source, this.pattern(prior))) {
            return false;
        }
        if (!this.covers(prior, this.pattern(source))) {
            return true;
        }
        const a = declared(this.types, source);
        const b = declared(this.types, prior);
        if (a === null || b === null) {
            if (a !== null || b !== null) {
                return a !== null;
            }
        } else if (!a.declaration.same(b.declaration)) {
            return a.declaration.position < b.declaration.position;
        }
        return source.position < prior.position;
    }

    body(this: mut<Images>, body: Body): void {
        const open: borrow<TemplateTypes | null> = body.rows.template;
        if (open !== null) {
            const output = body.result;
            if (output !== null) {
                this.add(open.result, output.type);
            }
            for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                this.add(open.slots.at(j), body.slot(new Id<Slot>(j)).type);
            }
            const tree = body.structure();
            for (let j: uint32 = 0; j < open.expressions.count(); j += 1) {
                this.add(open.expressions.at(j), rowAt(tree.expressions, j).type);
            }
        }
    }

    private components(parent: mut<Uint32Vector>, prepared: PairIndex | null): Uint32Vector {
        const count = this.pairs.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const a = leader(parent, this.pairs.leftAt(i));
            const b = leader(parent, this.pairs.rightAt(i));
            if (a !== b) {
                parent.replace(a > b ? a : b, (a > b ? b : a) + 1);
            }
        }
        let candidates = zeros(this.types.count());
        for (let i: uint32 = 0; i < count; i += 1) {
            const at = this.pairs.leftAt(i);
            const group = leader(parent, at);
            const prior = candidates.at(group);
            if (prior === 0 || this.prefer(new Id<TypeRow>(at), new Id<TypeRow>(prior - 1))) {
                candidates.replace(group, at + 1);
            }
        }
        this.check(parent, candidates);
        if (prepared !== null && prepared.count() !== 0) {
            // A subset may have its own covering declaration. Try an
            // anonymous layout only when no such declaration survives.
            let fallback = zeros(this.types.count());
            for (let i: uint32 = 0; i < count; i += 1) {
                const left = this.pairs.leftAt(i);
                const group = leader(parent, left);
                if (candidates.at(group) === 0) {
                    const source = prepared.lookup(left, 0);
                    if (source !== null) {
                        fallback.replace(group, source + 1);
                    }
                }
            }
            this.check(parent, fallback);
            for (let i: uint32 = 0; i < count; i += 1) {
                const group = leader(parent, this.pairs.leftAt(i));
                if (fallback.at(group) !== 0) {
                    candidates.replace(group, fallback.at(group));
                }
            }
        }
        return move(candidates);
    }

    private check(parent: mut<Uint32Vector>, candidates: mut<Uint32Vector>): void {
        for (let i: uint32 = 0; i < this.pairs.count(); i += 1) {
            const left = this.pairs.leftAt(i);
            const group = leader(parent, left);
            const best = candidates.at(group);
            if (best !== 0) {
                const source = new Id<TypeRow>(best - 1);
                const right = this.pairs.rightAt(i);
                if (!this.covers(source, new Id<TypeRow>(left)) || !this.covers(source, new Id<TypeRow>(right))) {
                    candidates.replace(group, 0);
                }
            }
        }
    }

    // Only written sources determine which columns can share a binder.
    // Two independent parameters may agree in every closed application.
    overlaps(): List<IdList<TypeRow>> {
        let parent = zeros(this.types.count());
        const candidates = this.components(parent, null);
        let positions = new PairIndex();
        let sources = createList<IdList<TypeRow>>();
        let included = new PairIndex();
        for (let i: uint32 = 0; i < this.pairs.count(); i += 1) {
            const left = this.pairs.leftAt(i);
            const group = leader(parent, left);
            const source = new Id<TypeRow>(left);
            if (
                candidates.at(group) !== 0 ||
                !this.types.kind(source).same(kindRecord) ||
                included.insert(left, 0, 0) !== null
            ) {
                continue;
            }
            const next = rowCount(sources);
            const prior = positions.insert(group, 0, next);
            const index = prior ?? next;
            if (prior === null) {
                appendRow(sources, new IdList<TypeRow>());
            }
            let members = editRow(sources, index);
            members.append(source);
        }
        return move(sources);
    }

    origins(prepared: PairIndex): Uint32Vector {
        let parent = zeros(this.types.count());
        const candidates = this.components(parent, prepared);
        let result = zeros(this.types.count());
        const count = this.pairs.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const left = this.pairs.leftAt(i);
            const best = candidates.at(leader(parent, left));
            if (best !== 0) {
                result.replace(best - 1, best);
            }
            result.replace(left, best);
            result.replace(this.pairs.rightAt(i), best);
        }
        return move(result);
    }
}

function leader(parent: mut<Uint32Vector>, start: uint32): uint32 {
    let root = start;
    while (parent.at(root) !== 0) {
        root = parent.at(root) - 1;
    }
    let at = start;
    while (at !== root) {
        const next = parent.at(at) - 1;
        parent.replace(at, root + 1);
        at = next;
    }
    return root;
}

// At this point all checked declarations and their substitutions exist,
// but a layout-only record can still be interned. Do not use target demand
// to decide whether two fields are independently variable.
function overlappingRecords(types: Types, rows: ProgramRows): List<IdList<TypeRow>> {
    let images = new Images(types);
    for (let i: uint32 = 0; i < rows.fields.count(); i += 1) {
        const field = rows.fields.at(new Id<Field>(i));
        images.add(field.declared, field.type);
    }
    for (let i: uint32 = 0; i < rows.instances.count(); i += 1) {
        images.body(rows.instances.at(new Id<InstanceKey>(i)).code.body);
    }
    for (let i: uint32 = 0; i < rows.closures.count(); i += 1) {
        images.body(rows.closures.at(new Id<ClosureKey>(i)).code.body);
    }
    return images.overlaps();
}

// Refine the equivalence of field positions by each open source. A column
// is a whole field term. For instance X[] and Y may fill one position.
function anonymousRecord(types: mut<Types>, sources: IdList<TypeRow>, offset: uint32): TypeId | null {
    const first = sources.at(0);
    const names: RecordNames = types.recordNames(first);
    const used = variables(types, first);
    if (used.count() === 0) {
        return null;
    }
    const owner = types.variable(used.at(0)).declaration;
    let columns = zeros(names.count);
    let varying = zeros(names.count);
    for (let i: uint32 = 0; i < sources.count(); i += 1) {
        const source = sources.at(i);
        if (types.recordNames(source).set !== names.set) {
            return null;
        }
        let classes = new PairIndex();
        for (let field: uint32 = 0; field < names.count; field += 1) {
            const term = types.argument(source, field);
            const prior = classes.insert(columns.at(field), term.position, field);
            columns.replace(field, prior ?? field);
            if (types.open(term) || !term.same(types.argument(first, field))) {
                varying.replace(field, 1);
            }
        }
    }
    let fields = new IdList<TypeRow>();
    let next = offset;
    for (let field: uint32 = 0; field < names.count; field += 1) {
        const prior = columns.at(field);
        if (prior !== field) {
            const repeated = fields.at(prior);
            fields.append(repeated);
        } else if (varying.at(field) === 0) {
            fields.append(types.argument(first, field));
        } else {
            fields.append(types.parameter(owner, next));
            next += 1;
        }
    }
    return types.recordOf(names, fields);
}

export function recordPatterns(types: mut<Types>, rows: ProgramRows): PairIndex {
    const overlaps = overlappingRecords(types, rows);
    let prepared = new PairIndex();
    if (rowCount(overlaps) === 0) {
        return move(prepared);
    }
    // Private positions follow every existing slot, including the holes
    // of applied type constructors. None receives a source parameter name.
    let offset: uint32 = 0;
    for (let i: uint32 = 0; i < types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (types.kind(type).same(kindVariable)) {
            const position = types.variable(type).position;
            if (position >= offset) {
                offset = position + 1;
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(overlaps); i += 1) {
        const sources = rowAt(overlaps, i);
        const pattern = anonymousRecord(types, sources, offset);
        if (pattern === null) {
            continue;
        }
        offset += types.argumentCount(pattern);
        for (let j: uint32 = 0; j < sources.count(); j += 1) {
            prepared.insert(sources.at(j).position, 0, pattern.position);
        }
    }
    return move(prepared);
}
