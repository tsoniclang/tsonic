import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Demand } from "../rows/demand.js";
import type { BodyList } from "../rows/body-list.js";
import {
    is,
    move,
    type ImplicitlyCopyable,
    type borrow,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../../platform/list.js";
import {
    kindAbsence,
    kindCallable,
    kindUnion,
    kindNominal,
    kindRecord,
    kindVariable,
} from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import { sameConvention } from "../../types/relations/relations.js";
import type { TypeId, TypeRow, AliasUse } from "../../types/rows/type-rows.js";
import { type Program } from "../rows/program.js";
import type { Selection } from "./publication/select.js";

// A union is sorted anew at each substitution. Only a unique nominal
// declaration identifies a varying tagged arm. In T | null the other
// arm follows from the absence arm even when T has no nominal head, as
// in { value: T } | null and T[] | null.
export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    if (!types.kind(union).same(kindUnion)) {
        return null;
    }
    const kind = types.kind(source);
    const count = types.memberCount(union);
    let found: TypeId | null = null;
    let ambiguous = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const item = types.member(union, i);
        if (item.same(source)) {
            return item;
        }
        const other = types.kind(item);
        const same =
            kind.same(kindNominal) &&
            other.same(kindNominal) &&
            types.nominalOwner(source).same(types.nominalOwner(item));
        if (
            same ||
            (count === 2 &&
                !kind.same(kindAbsence) &&
                (kind.same(kindVariable) ||
                    other.same(kindVariable) ||
                    (kind.same(other) && !kind.same(kindNominal))) &&
                types.kind(types.member(union, 1 - i)).same(kindAbsence))
        ) {
            // A later member may still be the exact match.
            ambiguous = found !== null;
            found = item;
        }
    }
    return ambiguous ? null : found;
}

class Images {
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

    origins(): Uint32Vector {
        let parent = zeros(this.types.count());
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
        for (let i: uint32 = 0; i < count; i += 1) {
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
        let result = zeros(this.types.count());
        for (let i: uint32 = 0; i < count; i += 1) {
            const left = this.pairs.leftAt(i);
            const best = candidates.at(leader(parent, left));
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

export function families(program: Program, selected: Selection): Uint32Vector {
    let images = new Images(program.types);
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (!is<Id<TypeRow>>(subject)) {
            continue;
        }
        const alias = declared(program.types, subject);
        if (alias !== null) {
            images.add(alias.template, subject);
            images.add(subject, subject);
        }
        if (!program.types.kind(subject).same(kindNominal) || program.types.argumentCount(subject) === 0) {
            continue;
        }
        const layout = program.classLayout(subject);
        if (layout !== null) {
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                images.add(field.declared, field.type);
            }
        }
    }
    const bodies: borrow<BodyList> = selected.facts.bodies;
    for (let i: uint32 = 0; i < bodies.count; i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const body: borrow<Body> = bodies.code(program, i).body;
        const open: borrow<TemplateTypes | null> = body.rows.template;
        if (open !== null) {
            const output = body.result;
            if (output !== null) {
                images.add(open.result, output.type);
            }
            for (let j: uint32 = 0; j < open.slots.count(); j += 1) {
                images.add(open.slots.at(j), body.slot(new Id<Slot>(j)).type);
            }
            const tree = body.structure();
            for (let j: uint32 = 0; j < open.expressions.count(); j += 1) {
                images.add(open.expressions.at(j), rowAt(tree.expressions, j).type);
            }
        }
    }
    return images.origins();
}

export class ShapeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string | null;

    constructor(type: TypeId, name: owned<string | null>) {
        this.type = type;
        this.name = name;
    }
}

// Match only positions that the comparison can relate. This is
// structural projection, with no solving of conditional or computed types.
function argumentsOf(types: Types, pattern: TypeId, image: TypeId, matches: mut<PairIndex>): boolean {
    if (!types.open(pattern)) {
        return pattern.same(image);
    }
    const kind = types.kind(pattern);
    if (kind.same(kindVariable)) {
        const prior = matches.insert(pattern.position, 0, image.position);
        return prior === null || prior === image.position;
    }
    if (!kind.same(types.kind(image))) {
        return false;
    }
    if (kind.same(kindUnion)) {
        const count = types.memberCount(pattern);
        if (count !== types.memberCount(image)) {
            return false;
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const member = types.member(pattern, i);
            const target = arm(types, image, member);
            if (target === null) {
                return false;
            }
            const back = arm(types, pattern, target);
            if (back === null || !back.same(member) || !argumentsOf(types, member, target, matches)) {
                return false;
            }
        }
        return true;
    }
    if (kind.same(kindCallable)) {
        if (!sameConvention(types, pattern, image)) {
            return false;
        }
        for (let i: uint32 = 0; i < types.parameterCount(pattern); i += 1) {
            if (!argumentsOf(types, types.parameterType(pattern, i), types.parameterType(image, i), matches)) {
                return false;
            }
        }
        return argumentsOf(types, types.resultType(pattern), types.resultType(image), matches);
    }
    if (kind.same(kindNominal)) {
        if (!types.nominalOwner(pattern).same(types.nominalOwner(image))) {
            return false;
        }
    } else if (kind.same(kindRecord)) {
        if (types.recordNames(pattern).set !== types.recordNames(image).set) {
            return false;
        }
    } else if (!kind.library()) {
        return false;
    }
    if (types.argumentCount(pattern) !== types.argumentCount(image)) {
        return false;
    }
    for (let i: uint32 = 0; i < types.argumentCount(pattern); i += 1) {
        if (!argumentsOf(types, types.argument(pattern, i), types.argument(image, i), matches)) {
            return false;
        }
    }
    return true;
}

export function declared(types: Types, source: TypeId): AliasUse | null {
    const use = types.aliasUses.application(source);
    if (use === null) {
        return null;
    }
    let matches = new PairIndex();
    if (!argumentsOf(types, use.template, source, matches) || matches.count() !== use.actuals.count) {
        return null;
    }
    for (let i: uint32 = 0; i < use.actuals.count; i += 1) {
        const variable = types.parameterAt(use.declaration, i);
        const value = variable === null ? null : matches.lookup(variable.position, 0);
        if (value === null || value !== types.argument(use.actuals, i).position) {
            return null;
        }
    }
    return use;
}

// The order in which a variable occurs in arms is independent of the
// order in which its owner declared it.
function variables(types: Types, source: TypeId): IdList<TypeRow> {
    let positions = new IdList<TypeRow>();
    let matches = new PairIndex();
    if (!argumentsOf(types, source, source, matches)) {
        return move(positions);
    }
    for (let i: uint32 = 0; i < matches.count(); i += 1) {
        const type = new Id<TypeRow>(matches.leftAt(i));
        const current = types.variable(type);
        let index = positions.count();
        positions.append(type);
        while (index !== 0) {
            const before = positions.at(index - 1);
            const other = types.variable(before);
            if (
                other.declaration.same(current.declaration)
                    ? other.position < current.position
                    : other.declaration.position < current.declaration.position
            ) {
                break;
            }
            positions.replace(index, before);
            index -= 1;
        }
        positions.replace(index, type);
    }
    return move(positions);
}

// An open union or record of the source, with the parameters of its alias or the variables in it.
export class SharedShape {
    readonly source: TypeId;
    readonly name: string | null;
    // Where the alias that gives the name is declared.
    readonly origin: Origin | null;
    readonly parameters: List<ShapeParameter>;
    private readonly types: borrow<Types, program>;
    readonly pattern: TypeId;

    constructor(program: Program, source: TypeId) {
        this.types = program.types;
        this.source = source;
        let parameters = createList<ShapeParameter>();
        const usage = declared(program.types, source);
        if (usage !== null) {
            this.name = program.name(usage.declaration);
            this.origin = program.rows.declarationOrigin(usage.declaration);
            this.pattern = usage.template;
            for (let i: uint32 = 0; i < usage.actuals.count; i += 1) {
                const type = program.types.parameterAt(usage.declaration, i);
                if (type !== null) {
                    appendRow(parameters, new ShapeParameter(type, program.parameterName(type)));
                }
            }
        } else {
            this.name = null;
            this.origin = null;
            this.pattern = source;
            const used = variables(program.types, source);
            for (let i: uint32 = 0; i < used.count(); i += 1) {
                const type = used.at(i);
                appendRow(parameters, new ShapeParameter(type, program.parameterName(type)));
            }
        }
        this.parameters = move(parameters);
    }

    argument(image: TypeId, position: uint32): TypeId | null {
        if (position >= rowCount(this.parameters)) {
            return null;
        }
        let matches = new PairIndex();
        if (!argumentsOf(this.types, this.pattern, image, matches)) {
            return null;
        }
        const actual = matches.lookup(rowAt(this.parameters, position).type.position, 0);
        return actual === null ? null : new Id<TypeRow>(actual);
    }
}
