import { declared } from "../rows/patterns.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Demand } from "../rows/demand.js";
import { type owned, is, type ImplicitlyCopyable, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { kindAbsence, kindUnion } from "../../types/domains/domains.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { siteOf, type AliasName, type Program, type SourceSite } from "../rows/program.js";
import { Host } from "./control/bodies.js";
import { pascalCase } from "../../base/text/name-style.js";
import { compareScalars } from "../../base/text/text-order.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { Selection } from "./publication/select.js";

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
                    new PlaceName(row.site, routine, noun === null ? row.names.stem : noun),
                );
            }
            for (let j: uint32 = 0; j < body.expressionCount(); j += 1) {
                const row = body.expression(body.expressionRef(j));
                if (program.types.memberCount(row.type) > 3) {
                    this.place(program.types, row.type, new PlaceName(row.site, routine, row.names.stem));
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
