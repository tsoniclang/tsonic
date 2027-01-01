import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { TemplateTypes, Body } from "../../core/bodies/body.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Demand } from "../rows/demand.js";
import type { InstanceKey } from "../../core/storage/key.js";
import {
    type owned,
    is,
    move,
    type ImplicitlyCopyable,
    type borrow,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindAbsence, kindUnion, kindList, kindNominal, kindVariable } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow, UnionUse } from "../../types/rows/type-rows.js";
import { siteOf, type AliasName, type Program, type SourceSite } from "../rows/program.js";
import { Host } from "./control/bodies.js";
import { pascalCase } from "../../base/text/name-style.js";
import { compareScalars } from "../../base/text/text-order.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { Selection } from "./control/select.js";

// A union is sorted anew at each substitution. Only a unique nominal
// declaration identifies a varying tagged arm. In T | null the other
// arm follows from the absence arm even when T has no nominal head.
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
                (kind.same(kindVariable) || other.same(kindVariable)) &&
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
    private counts: Uint32Vector;

    constructor(types: Types) {
        this.types = types;
        this.pairs = new PairIndex();
        this.counts = zeros(types.count());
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
        if (
            (!kind.same(kindList) && !kind.same(kindNominal)) ||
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
        this.pairs.insert(source.position, closed.position, 0);
        const prior = this.counts.at(source.position);
        this.counts.replace(source.position, prior + 1);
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

    origins(): Uint32Vector {
        let result = zeros(this.types.count());
        for (let i: uint32 = 0; i < this.pairs.count(); i += 1) {
            const source = this.pairs.leftAt(i);
            const closed = this.pairs.rightAt(i);
            const prior = result.at(closed);
            const count = this.counts.at(source);
            if (
                prior === 0 ||
                count > this.counts.at(prior - 1) ||
                (count === this.counts.at(prior - 1) && source < prior - 1)
            ) {
                result.replace(closed, source + 1);
            }
        }
        return move(result);
    }
}

export function unions(program: Program, selected: Selection): Uint32Vector {
    let images = new Images(program.types);
    const demands: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const subject = rowAt(demands, i).subject;
        if (!is<Id<TypeRow>>(subject)) {
            continue;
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
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (!selected.facts.index.body(i)) {
            continue;
        }
        const instance = program.instance(new Id<InstanceKey>(i));
        const open: borrow<TemplateTypes | null> = instance.code.body.rows.template;
        if (open !== null) {
            const body: borrow<Body> = instance.code.body;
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

export class UnionParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly name: string | null;

    constructor(type: TypeId, name: string | null) {
        this.type = type;
        this.name = name;
    }
}

// Match only positions that the union comparison can relate. This is
// structural projection, with no solving of conditional or computed types.
function argumentsOf(types: Types, pattern: TypeId, image: TypeId, bindings: mut<PairIndex>): boolean {
    if (!types.open(pattern)) {
        return pattern.same(image);
    }
    const kind = types.kind(pattern);
    if (kind.same(kindVariable)) {
        const prior = bindings.insert(pattern.position, 0, image.position);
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
            if (back === null || !back.same(member) || !argumentsOf(types, member, target, bindings)) {
                return false;
            }
        }
        return true;
    }
    if (kind.same(kindNominal)) {
        if (!types.nominalOwner(pattern).same(types.nominalOwner(image))) {
            return false;
        }
    } else if (!kind.same(kindList)) {
        return false;
    }
    if (types.argumentCount(pattern) !== types.argumentCount(image)) {
        return false;
    }
    for (let i: uint32 = 0; i < types.argumentCount(pattern); i += 1) {
        if (!argumentsOf(types, types.argument(pattern, i), types.argument(image, i), bindings)) {
            return false;
        }
    }
    return true;
}

function declared(types: Types, source: TypeId): UnionUse | null {
    const use = types.unionAliases.application(source);
    if (use === null) {
        return null;
    }
    let bindings = new PairIndex();
    if (!argumentsOf(types, use.template, source, bindings) || bindings.count() !== use.actuals.count) {
        return null;
    }
    for (let i: uint32 = 0; i < use.actuals.count; i += 1) {
        const variable = types.parameterAt(use.declaration, i);
        const value = variable === null ? null : bindings.lookup(variable.position, 0);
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
    let bindings = new PairIndex();
    if (!argumentsOf(types, source, source, bindings)) {
        return move(positions);
    }
    for (let i: uint32 = 0; i < bindings.count(); i += 1) {
        const type = new Id<TypeRow>(bindings.leftAt(i));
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

export class SharedUnion {
    readonly source: TypeId;
    readonly name: string | null;
    readonly parameters: List<UnionParameter>;
    private readonly types: borrow<Types, program>;
    readonly pattern: TypeId;

    constructor(program: Program, source: TypeId) {
        this.types = program.types;
        this.source = source;
        let parameters = createList<UnionParameter>();
        const usage = declared(program.types, source);
        if (usage !== null) {
            this.name = program.name(usage.declaration);
            this.pattern = usage.template;
            for (let i: uint32 = 0; i < usage.actuals.count; i += 1) {
                const type = program.types.parameterAt(usage.declaration, i);
                if (type !== null) {
                    appendRow(parameters, new UnionParameter(type, program.rows.parameterName(type)));
                }
            }
        } else {
            this.name = null;
            this.pattern = source;
            const used = variables(program.types, source);
            for (let i: uint32 = 0; i < used.count(); i += 1) {
                const type = used.at(i);
                appendRow(parameters, new UnionParameter(type, program.rows.parameterName(type)));
            }
        }
        this.parameters = move(parameters);
    }

    argument(image: TypeId, position: uint32): TypeId | null {
        if (position >= rowCount(this.parameters)) {
            return null;
        }
        let bindings = new PairIndex();
        if (!argumentsOf(this.types, this.pattern, image, bindings)) {
            return null;
        }
        const actual = bindings.lookup(rowAt(this.parameters, position).type.position, 0);
        return actual === null ? null : new Id<TypeRow>(actual);
    }
}

class PlaceName implements ImplicitlyCopyable {
    readonly site: SourceSite;
    readonly owner: string;
    readonly noun: string;

    constructor(site: SourceSite, owner: owned<string>, noun: owned<string>) {
        this.site = site;
        this.owner = owner;
        this.noun = noun;
    }
}

function earlier(a: SourceSite, b: SourceSite): boolean {
    const path = compareScalars(a.source, b.source);
    if (path !== 0) {
        return path < 0;
    }
    if (a.start !== b.start) {
        return a.start < b.start;
    }
    return compareScalars(a.instance, b.instance) < 0;
}

function payloadCount(types: Types, type: TypeId): uint32 {
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
        if (!types.kind(types.member(type, i)).same(kindAbsence)) {
            count += 1;
        }
    }
    return count;
}

function memberOf(types: Types, type: TypeId, member: TypeId): boolean {
    for (let i: uint32 = 0; i < types.memberCount(type); i += 1) {
        if (types.member(type, i).same(member)) {
            return true;
        }
    }
    return false;
}

// Only exact membership counts. A nominal match with other arguments
// would suggest a subtraction that does not produce the requested type.
function closest(program: Program, type: TypeId, count: uint32): AliasName | null {
    let found: AliasName | null = null;
    let first: SourceSite | null = null;
    let limit = count + 2;
    for (let i: uint32 = 0; i < program.rows.aliasNames.count(); i += 1) {
        const alias = program.rows.aliasNames.at(new Id<AliasName>(i));
        if (!program.types.kind(alias.type).same(kindUnion)) {
            continue;
        }
        const total = payloadCount(program.types, alias.type);
        if (total < count || total > limit) {
            continue;
        }
        const origin = program.rows.declarationOrigin(alias.declaration);
        if (origin === null) {
            continue;
        }
        const site = siteOf(program, origin);
        if (total === limit && first !== null && !earlier(site, first)) {
            continue;
        }
        let subset = true;
        for (let j: uint32 = 0; j < program.types.memberCount(type); j += 1) {
            const item = program.types.member(type, j);
            if (!program.types.kind(item).same(kindAbsence) && !memberOf(program.types, alias.type, item)) {
                subset = false;
                break;
            }
        }
        if (subset) {
            found = alias;
            first = site;
            limit = total;
        }
    }
    return found;
}

function arms(program: Program, selected: Selection, type: TypeId, alias: AliasName | null): string {
    let text = createText();
    const all = alias === null ? type : alias.type;
    if (alias !== null) {
        appendText(text, program.name(alias.declaration));
    }
    let first = true;
    for (let i: uint32 = 0; i < program.types.memberCount(all); i += 1) {
        const item = program.types.member(all, i);
        if (program.types.kind(item).same(kindAbsence) || (alias !== null && memberOf(program.types, type, item))) {
            continue;
        }
        if (!first) {
            appendText(text, "Or");
        } else if (alias !== null) {
            appendText(text, "Without");
        }
        appendText(text, pascalCase(selected.facts.names.plainType(item)));
        first = false;
    }
    return finishText(text);
}

export class UnionNames {
    private positions: PairIndex;
    private places: List<PlaceName>;

    constructor(program: Program, selected: Selection) {
        this.positions = new PairIndex();
        this.places = createList<PlaceName>();
        for (let i: uint32 = 0; i < selected.facts.bodies.count; i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const body = selected.body(i, new Host());
            const name = body.definition.name;
            const routine = name === null ? "Initialize" : name;
            for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
                const row = rowAt(body.bindings, j);
                if (program.types.memberCount(row.type) <= 3) {
                    continue;
                }
                const noun = row.name;
                this.place(
                    program.types,
                    row.type,
                    new PlaceName(row.site, routine, noun === null ? row.suggestion : noun),
                );
            }
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                const row = body.expression(body.expressionRef(j));
                if (program.types.memberCount(row.type) > 3) {
                    this.place(program.types, row.type, new PlaceName(row.site, routine, row.suggestion));
                }
            }
            if (program.types.memberCount(body.signature.result.type) > 3) {
                this.place(
                    program.types,
                    body.signature.result.type,
                    new PlaceName(body.definition.site, routine, "Result"),
                );
            }
        }
        const demands: borrow<List<Demand>> = selected.facts.demand;
        for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
            const type = rowAt(demands, i).subject;
            if (!is<Id<TypeRow>>(type)) {
                continue;
            }
            const layout = program.classLayout(type);
            if (layout === null) {
                continue;
            }
            for (let j: uint32 = 0; j < layout.fields.count; j += 1) {
                const field = program.field(program.at(layout.fields, j));
                const origin = field.origin;
                if (origin !== null && program.types.memberCount(field.type) > 3) {
                    this.place(
                        program.types,
                        field.type,
                        new PlaceName(siteOf(program, origin), layout.name, field.name),
                    );
                }
            }
        }
    }

    private place(this: mut<UnionNames>, types: Types, type: TypeId, name: PlaceName): void {
        const root = types.withoutAbsence(type);
        const prior = this.positions.insert(root.position, 0, rowCount(this.places));
        if (prior === null) {
            appendRow(this.places, name);
        } else if (earlier(name.site, rowAt(this.places, prior).site)) {
            replaceRow(this.places, prior, name);
        }
    }

    name(program: Program, selected: Selection, sources: Uint32Vector, type: TypeId): string {
        const root = program.types.withoutAbsence(type);
        if (selected.facts.names.home(root) !== null) {
            return selected.facts.names.plainType(root);
        }
        if (selected.facts.names.home(type) !== null) {
            return selected.facts.names.plainType(type);
        }
        const source = sources.at(type.position);
        const use = declared(program.types, source === 0 ? type : new Id<TypeRow>(source - 1));
        if (use !== null) {
            return program.name(use.declaration);
        }
        const count = payloadCount(program.types, root);
        const alias = closest(program, root, count);
        if (alias !== null || count <= 3) {
            return arms(program, selected, root, alias);
        }
        const index = this.positions.lookup(root.position, 0);
        if (index === null) {
            return "Union";
        }
        const place = rowAt(this.places, index);
        let text = createText();
        appendText(text, pascalCase(place.owner));
        appendText(text, place.noun === "" ? "Value" : pascalCase(place.noun));
        return finishText(text);
    }
}
