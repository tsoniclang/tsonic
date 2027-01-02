import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { BodyId, ExternalId, ExternalKey, InstanceKey } from "../../../core/storage/key.js";
import { is, move, type owned, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../../platform/list.js";
import { ClassType, type TypeId, type TypeRow } from "../../../types/rows/type-rows.js";
import { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import { type ExternalForms, selectedLinks } from "../external-forms.js";
import { families } from "../families.js";
import type { Selection } from "../publication/select.js";
import type { Needs } from "./sites.js";

function layouts(program: Program, selected: Selection, sources: Uint32Vector): Uint32Vector {
    let wanted = zeros(program.types.count());
    const demand = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demand); i += 1) {
        const subject = rowAt(demand, i).subject;
        if (is<Id<TypeRow>>(subject)) {
            wanted.replace(subject.position, 1);
        }
    }
    let heads = new PairIndex();
    for (let i: uint32 = 0; i < wanted.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        const shape = program.types.at(type).shape;
        const source = sources.at(i);
        let first = i;
        if (
            wanted.at(i) !== 0 &&
            is<ClassType>(shape) &&
            shape.actuals.count !== 0 &&
            program.classLayout(type) !== null
        ) {
            first = heads.insert(shape.declaration.position, 0, i) ?? i;
        } else if (source !== 0) {
            first = heads.insert(source - 1, 1, i) ?? i;
        }
        wanted.replace(i, first);
    }
    return move(wanted);
}

export class Groups {
    private readonly list: BodyList;
    private readonly heads: Uint32Vector;
    private readonly next: Uint32Vector;
    private readonly sources: Uint32Vector;
    private readonly layouts: Uint32Vector;
    private readonly links: PairIndex;
    private readonly total: uint32;

    constructor(program: Program, selected: Selection, needs: Needs, links: owned<ExternalForms | null>) {
        const list = new BodyList(program);
        let heads = zeros(list.count);
        let tails = zeros(list.count);
        let next = zeros(list.count);
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < list.count; i += 1) {
            heads.replace(i, i);
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const first = needs.written.form(list.identity(i));
            if (first === i) {
                count += 1;
            } else {
                heads.replace(i, first);
                next.replace(tails.at(first), i + 1);
            }
            tails.replace(first, i);
        }
        const sources = families(program, selected);
        this.layouts = layouts(program, selected, sources);
        this.sources = move(sources);
        this.list = move(list);
        this.heads = move(heads);
        this.next = move(next);
        this.links = selectedLinks(program, selected, links);
        this.total = count;
    }

    private first(id: BodyId): uint32 {
        const index = is<Id<InstanceKey>>(id) ? this.list.instance(id) : this.list.closure(id);
        return this.heads.at(index);
    }

    body(id: BodyId): BodyId {
        return this.list.identity(this.first(id));
    }

    source(type: TypeId): TypeId | null {
        const source = this.sources.at(type.position);
        return source === 0 ? null : new Id<TypeRow>(source - 1);
    }

    type(type: TypeId): TypeId {
        return new Id<TypeRow>(this.layouts.at(type.position));
    }

    external(id: ExternalId): ExternalId | null {
        const first = this.links.lookup(id.position, 0);
        return first === null ? null : new Id<ExternalKey>(first);
    }

    members(id: BodyId): List<BodyId> {
        let result = createList<BodyId>();
        let member = this.first(id) + 1;
        while (member !== 0) {
            appendRow<BodyId>(result, this.list.identity(member - 1));
            member = this.next.at(member - 1);
        }
        return move(result);
    }

    count(): uint32 {
        return this.total;
    }
}
