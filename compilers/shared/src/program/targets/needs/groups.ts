import type { Demand } from "../../rows/demand.js";
import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { BodyId, InstanceId, InstanceKey, ExternalId, ExternalKey } from "../../../core/storage/key.js";
import { Error, is, move, type borrow, type owned, type uint32 } from "../../../platform/core.js";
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
    const demand: borrow<List<Demand>> = selected.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demand); i += 1) {
        const subject = rowAt(demand, i).subject;
        if (is<Id<TypeRow>>(subject)) {
            wanted.replace(subject.position, 1);
        }
    }
    let heads = new PairIndex();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let i: uint32 = 0; i < wanted.count(); i += 1) {
            const source = sources.at(i);
            if (source !== 0 && (pass !== 0 || wanted.at(i) !== 0) && !program.types.open(new Id<TypeRow>(i))) {
                heads.insert(source - 1, 1, i);
            }
        }
    }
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
            first = heads.lookup(source - 1, 1) ?? i;
        }
        wanted.replace(i, first);
    }
    return move(wanted);
}

export class Groups {
    private readonly list: BodyList;
    private readonly needs: borrow<Needs, needs>;
    private readonly sources: Uint32Vector;
    private readonly layouts: Uint32Vector;
    private readonly links: PairIndex;
    private readonly total: uint32;

    constructor(program: Program, selected: Selection, needs: Needs, links: owned<ExternalForms | null>) {
        const list = new BodyList(program);
        let count: uint32 = 0;
        for (let i: uint32 = 0; i < list.count; i += 1) {
            if (selected.facts.index.body(i) && needs.written.form(list.identity(i)) === i) {
                count += 1;
            }
        }
        const sources = families(program, selected);
        this.layouts = layouts(program, selected, sources);
        this.sources = move(sources);
        this.list = move(list);
        this.needs = needs;
        this.links = selectedLinks(program, selected, links);
        this.total = count;
    }

    instance(id: InstanceId): InstanceId {
        const group = this.body(id);
        if (!is<Id<InstanceKey>>(group)) {
            throw new Error("A method cannot be represented by an arrow");
        }
        return group;
    }

    body(id: BodyId): BodyId {
        return this.list.identity(this.needs.written.form(id));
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
        let member = this.needs.written.form(id) + 1;
        while (member !== 0) {
            appendRow<BodyId>(result, this.list.identity(member - 1));
            member = this.needs.written.after(member - 1);
        }
        return move(result);
    }

    count(): uint32 {
        return this.total;
    }
}
