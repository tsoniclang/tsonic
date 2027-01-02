import { appendNumber } from "../../../base/text/digits.js";
import { appendText, createText, finishText } from "../../../platform/unicode.js";
import type { TemplateTypes } from "../../../core/bodies/body.js";
import type { Written } from "../publication/written.js";
import { Id } from "../../../base/identity/id.js";
import { BodyList } from "../../rows/body-list.js";
import { uncovered, endBinding, type Gap } from "./coverage.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import type { DeclarationId } from "../../../names/declarations/declaration.js";
import { IdList } from "../../../base/identity/list.js";
import { BindingRef, Point, ExpressionRef } from "../../../core/bodies/structure.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { EndValue, EndRange } from "../control/cleanup.js";
import { Host } from "../control/bodies.js";
import { type BodyId, type ExternalId, type InstanceId, InstanceKey } from "../../../core/storage/key.js";
import {
    Error,
    is,
    move,
    type origins,
    type ImplicitlyCopyable,
    type borrow,
    type owned,
    type uint32,
} from "../../../platform/core.js";
import { type List, appendRow, createList, rowAt, rowCount } from "../../../platform/list.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import { Result, type SelectedBody, type Storage } from "../control/bodies.js";
import type { SiteCheck } from "../control/events.js";
import type { Selection, UnionSupply } from "../publication/select.js";
import type { Requirements } from "./carry.js";
import type { Supplier } from "./answers.js";
import {
    Call,
    Parameter,
    HeadSite,
    FieldSite,
    type Fact,
    type NeedId,
    type Requirement,
    type RequirementId,
    type Site,
} from "./need.js";

export class AsWritten implements ImplicitlyCopyable {}
export class ByParameter implements ImplicitlyCopyable {
    readonly requirement: RequirementId;
    constructor(requirement: RequirementId) {
        this.requirement = requirement;
    }
}
export class Fixed implements ImplicitlyCopyable {
    readonly term: TypeId | InstanceId | ExternalId;
    constructor(term: TypeId | InstanceId | ExternalId) {
        this.term = term;
    }
}
export type Form = AsWritten | ByParameter | Fixed;

export class EndEffects implements ImplicitlyCopyable {
    readonly needed: boolean;
    readonly fails: boolean;
    readonly executor: boolean;
    constructor(needed: boolean, fails: boolean, executor: boolean) {
        this.needed = needed;
        this.fails = fails;
        this.executor = executor;
    }
}

export class WrittenHead {
    readonly own: DeclarationId | null;
    readonly path: uint32;
    readonly number: uint32;
    readonly requirements: IdList<Requirement>;
    readonly ends: Uint32Vector;

    constructor(
        number: uint32,
        own: DeclarationId | null,
        path: uint32,
        requirements: owned<IdList<Requirement>>,
        ends: owned<Uint32Vector>,
    ) {
        this.number = number;
        this.own = own;
        this.path = path;
        this.requirements = move(requirements);
        this.ends = move(ends);
    }
}

export class WrittenDefinition {
    readonly own: DeclarationId | null;
    readonly path: uint32;
    readonly body: borrow<SelectedBody, body>;
    readonly requirements: borrow<IdList<Requirement>, head>;
    private readonly selected: borrow<Selection, selected>;
    private readonly table: borrow<Requirements, table>;
    private readonly ends: borrow<Uint32Vector, head>;

    constructor(body: SelectedBody, head: WrittenHead, selected: Selection, table: Requirements) {
        this.body = body;
        this.own = head.own;
        this.path = head.path;
        this.requirements = head.requirements;
        this.selected = selected;
        this.table = table;
        this.ends = head.ends;
    }

    private originsOf(binding: BindingRef | null): UnionSupply | null {
        const list: borrow<BodyList> = this.selected.facts.bodies;
        const members = this.table.groups().members(this.body.id);
        let answer: UnionSupply | null = null;
        for (let i: uint32 = 0; i < rowCount(members); i += 1) {
            const id = rowAt(members, i);
            const number = is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
            const local = binding === null ? null : this.table.declared().written.binding(id, binding);
            if (binding !== null && local === null) {
                continue;
            }
            const supply =
                local === null
                    ? this.selected.unions.result(number)
                    : this.selected.unions.binding(number, local.position);
            if (supply !== null) {
                answer = answer === null ? supply : answer.join(supply);
            }
        }
        return answer;
    }

    union(binding: BindingRef): UnionSupply | null {
        this.body.binding(binding);
        return this.originsOf(binding);
    }

    resultUnion(): UnionSupply | null {
        return this.originsOf(null);
    }

    narrowerSources(position: uint32): IdList<TypeRow> {
        let result = new IdList<TypeRow>();
        let seen = new PairIndex();
        const list: borrow<BodyList> = this.selected.facts.bodies;
        const members = this.table.groups().members(this.body.id);
        for (let i: uint32 = 0; i < rowCount(members); i += 1) {
            const id = rowAt(members, i);
            const number = is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
            const sources = this.selected.unions.narrowerSources(number, position);
            for (let j: uint32 = 0; j < sources.count(); j += 1) {
                const type = sources.at(j);
                if (seen.insert(type.position, 0, 0) === null) {
                    result.append(type);
                }
            }
        }
        return move(result);
    }

    end(binding: BindingRef): EndEffects {
        this.body.binding(binding);
        const bits = this.ends.at(binding.position);
        return new EndEffects((bits & 1) !== 0, (bits & 2) !== 0, (bits & 4) !== 0);
    }

    form(need: NeedId, site: Site, requirements: Requirements): Form {
        requirements.supply(this.body.id, need, site);
        const id = requirements.direct(need);
        if (id !== null && is<Parameter>(requirements.answer(need))) {
            return new ByParameter(id);
        }
        const fact: borrow<Fact> = requirements.need(need).fact;
        if (is<Call>(fact)) {
            const key = fact.open;
            if (is<InstanceKey>(key) && !key.made()) {
                const name = requirements.functionBody(key.declaration());
                if (name !== null) {
                    return new Fixed(name);
                }
            }
        }
        return new AsWritten();
    }

    supply(need: NeedId, site: Site, solutions: Requirements): borrow<List<Supplier>, solutions> {
        return solutions.supply(this.body.id, need, site);
    }

    check(need: NeedId, site: Site, application: InstanceId | null, requirements: Requirements): SiteCheck | null {
        return requirements.check(this.body.id, need, site, application);
    }

    private additional(node: uint32 | null, bit: uint32): boolean {
        return node !== null && this.table.loans().lookup(node, bit) !== null;
    }

    storedLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.storedLoan || this.additional(place.loanNode, 0);
        }
        return place.storedLoan || this.additional(place.loanNode, 0);
    }

    interfaceLoan(place: Storage | Result): boolean {
        if (is<Result>(place)) {
            return place.interfaceLoan || this.additional(place.loanNode, 1);
        }
        return place.interfaceLoan || this.additional(place.loanNode, 1);
    }
}

function endings(selected: Selection, requirements: Requirements, body: SelectedBody): Uint32Vector {
    const list: borrow<BodyList> = selected.facts.bodies;
    const members = requirements.groups().members(body.id);
    let ends = zeros(rowCount(body.bindings));
    const written: borrow<Written> = requirements.declared().written;
    for (let i: uint32 = 0; i < rowCount(members); i += 1) {
        const id = rowAt(members, i);
        const number = is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
        const closed = selected.body(number, new Host());
        const work = closed.endingUses();
        if (rowCount(work) === 0) {
            continue;
        }
        let mapped = zeros(rowCount(closed.bindings));
        for (let j: uint32 = 0; j < rowCount(body.bindings); j += 1) {
            const local = written.binding(id, new BindingRef(body.owner, j));
            if (local !== null) {
                mapped.replace(local.position, j + 1);
            }
        }
        for (let j: uint32 = 0; j < rowCount(work); j += 1) {
            const end = rowAt(work, j);
            const place = endBinding(end);
            if (place === null || mapped.at(place.position) === 0) {
                continue;
            }
            const slot = mapped.at(place.position) - 1;
            const type = is<EndValue>(end) ? end.type : is<EndRange>(end) ? end.element : closed.binding(place).type;
            let bits = ends.at(slot) | 1;
            if (selected.facts.failures.release(type)) {
                bits = bits | 2;
            }
            if (selected.facts.needsExecutorRelease(type)) {
                bits = bits | 4;
            }
            ends.replace(slot, bits);
        }
    }
    return move(ends);
}

function explainGap(body: SelectedBody, first: uint32, number: uint32, gap: Gap): string {
    let message = createText();
    appendText(message, "Uncovered application of ");
    const name: borrow<string | null> = body.definition.name;
    if (name === null) {
        appendText(message, body.definition.site.source);
        appendText(message, " at ");
        appendNumber(message, body.definition.site.start);
    } else {
        appendText(message, name);
    }
    appendText(message, " in group ");
    appendNumber(message, first);
    appendText(message, ", application ");
    appendNumber(message, number);
    appendText(message, ", path ");
    appendNumber(message, gap.site.path);
    const at = gap.site.at;
    if (is<Point>(at)) {
        const node = at.node;
        appendText(message, is<ExpressionRef>(node) ? ", expression " : ", statement ");
        appendNumber(message, is<ExpressionRef>(node) ? node.position : node.position);
        appendText(message, ", phase ");
        appendNumber(message, at.phase);
    } else if (is<BindingRef>(at)) {
        appendText(message, ", binding ");
        appendNumber(message, at.position);
    } else if (is<HeadSite>(at)) {
        const input = at.input;
        if (input === null) {
            appendText(message, ", result");
        } else {
            appendText(message, ", input ");
            appendNumber(message, input);
        }
    } else if (is<FieldSite>(at)) {
        appendText(message, ", field ");
        appendNumber(message, at.position);
    } else {
        appendText(message, ", region ");
        appendNumber(message, at.entry);
        appendText(message, ", step ");
        appendNumber(message, at.step);
    }
    appendText(message, ", property ");
    appendNumber(message, gap.property);
    return finishText(message);
}

export class WrittenDefinitions {
    private readonly list: BodyList;
    private readonly rows: List<WrittenHead>;
    private readonly selected: borrow<Selection, selected>;
    private readonly table: borrow<Requirements, requirements>;
    private readonly positions: PairIndex;
    private readonly arrows: PairIndex;

    constructor(program: Program, selected: Selection, requirements: Requirements) {
        const list = new BodyList(program);
        const needs = requirements.declared();
        const groups = requirements.groups();
        let positions = new PairIndex();
        let arrows = new PairIndex();
        let rows = createList<WrittenHead>();
        for (let i: uint32 = 0; i < list.count; i += 1) {
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const id = list.identity(i);
            const first = needs.written.form(id);
            const body = needs.written.body(selected, first);
            const root = is<Id<InstanceKey>>(id) ? id : program.closure(id).owner;
            const owner = program.rows.sourceOwner(root);
            const template: borrow<TemplateTypes | null> = list.code(program, i).body.rows.template;
            if (template !== null && owner !== null) {
                const missing = uncovered(program, selected, requirements, body, id);
                if (missing !== null) {
                    throw new Error(explainGap(body, first, i, missing));
                }
            }
            if (first === i) {
                const head = owner === null ? new IdList<Requirement>() : requirements.of(owner);
                positions.insert(i, 0, rowCount(rows));
                appendRow(
                    rows,
                    new WrittenHead(
                        first,
                        owner,
                        template === null ? 0 : template.path,
                        move(head),
                        endings(selected, requirements, body),
                    ),
                );
            } else {
                const index = positions.lookup(first, 0);
                if (index === null) {
                    throw new Error("Missing first application in a written group");
                }
                positions.insert(i, 0, index);
            }
            const enclosing = groups.body(root);
            if (!is<Id<InstanceKey>>(enclosing)) {
                throw new Error("A root cannot name a closure");
            }
            const row = positions.lookup(i, 0);
            if (row !== null && template !== null && template.path !== 0) {
                const prior = arrows.insert(enclosing.position, template.path, row);
                if (prior !== null && prior !== row) {
                    throw new Error("Two written arrows have the same source path");
                }
            }
        }
        this.list = move(list);
        this.rows = move(rows);
        this.positions = move(positions);
        this.arrows = move(arrows);
        this.selected = selected;
        this.table = requirements;
    }

    private published(index: uint32): borrow<SelectedBody, this> {
        const row = rowAt(this.rows, index);
        return this.table.declared().written.body(this.selected, row.number);
    }

    private view(index: uint32): origins<WrittenDefinition, this> {
        return new WrittenDefinition(this.published(index), rowAt(this.rows, index), this.selected, this.table);
    }

    private position(id: BodyId): uint32 {
        const index = is<Id<InstanceKey>>(id) ? this.list.instance(id) : this.list.closure(id);
        const row = this.positions.lookup(index, 0);
        if (row === null) {
            throw new Error("No written definition outside the selection");
        }
        return row;
    }

    body(id: BodyId): borrow<SelectedBody, this> {
        return this.published(this.position(id));
    }

    binding(id: BodyId, at: BindingRef): BindingRef | null {
        return this.table.declared().written.binding(id, at);
    }

    expression(id: BodyId, at: ExpressionRef): ExpressionRef | null {
        const local = this.table.declared().written.here(id, at);
        if (local === null || is<ExpressionRef>(local)) {
            return local;
        }
        throw new Error("An expression cannot correspond to a statement");
    }

    at(id: BodyId): origins<WrittenDefinition, this> {
        return this.view(this.position(id));
    }

    arrow(own: InstanceId, path: uint32): origins<WrittenDefinition | null, this> {
        const enclosing = this.at(own);
        const root = enclosing.body.id;
        if (!is<Id<InstanceKey>>(root) || path === 0) {
            throw new Error("Expected a function and an arrow path");
        }
        const row = this.arrows.lookup(root.position, path);
        return row === null ? null : this.view(row);
    }
}
