// Declaration attributes belong to source identities. No executable operation refers to them.
import { PairIndex } from "../../base/identity/pair-index.js";
import type { CoreMarker } from "../../names/declarations/core.js";
import type { AttributePlace } from "../../source/facts.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import {
    type borrow,
    Error,
    move,
    type owned,
    type ImplicitlyCopyable,
    is,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
export {
    attrInline,
    attrAlign,
    attrPacked,
    attrCname,
    attrDeprecated,
    type CoreMarker,
} from "../../names/declarations/core.js";
export {
    attrFunction,
    attrClass,
    attrRecord,
    attrMethod,
    attrField,
    attrConstructor,
    attrParameter,
    type AttributePlace,
} from "../../source/facts.js";

import type { Scalar } from "../../types/domains/value.js";

export class AttributeMember implements ImplicitlyCopyable {
    readonly name: string;
    readonly parameter: uint32 | null;

    constructor(name: owned<string>, parameter: uint32 | null) {
        this.name = name;
        this.parameter = parameter;
    }
}

export class AttributeSubject implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly origin: Origin;
    readonly place: AttributePlace;
    readonly label: string;
    readonly member: string;
    readonly parameter: uint32 | null;

    constructor(
        declaration: DeclarationId,
        origin: Origin,
        place: AttributePlace,
        label: owned<string>,
        member: AttributeMember | null,
    ) {
        this.declaration = declaration;
        this.origin = origin;
        this.place = place;
        this.label = label;
        this.member = member === null ? "" : member.name;
        this.parameter = member === null ? null : member.parameter;
    }
}

export class AttributeArgument implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string | Scalar;
    readonly site: Origin;

    constructor(name: owned<string>, value: string | Scalar, site: Origin) {
        this.name = name;
        this.value = value;
        this.site = site;
    }
}

export class Attribute implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly subject: Origin;
    readonly place: AttributePlace;
    readonly label: string;
    readonly member: string;
    readonly parameter: uint32 | null;
    readonly site: Origin;
    readonly marker: string;
    readonly library: boolean;
    readonly first: uint32;
    readonly count: uint32;
    readonly core: CoreMarker | null;

    constructor(
        target: AttributeSubject,
        site: Origin,
        marker: owned<string>,
        core: CoreMarker | null,
        inputs: Inputs,
    ) {
        this.declaration = target.declaration;
        this.subject = target.origin;
        this.place = target.place;
        this.label = target.label;
        this.member = target.member;
        this.parameter = target.parameter;
        this.site = site;
        this.marker = marker;
        this.library = core === null;
        this.core = core;
        this.first = inputs.first;
        this.count = inputs.count;
    }
}

export class Inputs implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        this.first = first;
        this.count = count;
    }
}

export class Attributes {
    private requests: List<Attribute>;
    private links: PairIndex | null;
    private direct: PairIndex;
    private parameters: PairIndex;
    private marked: PairIndex;
    private argumentsList: List<AttributeArgument>;

    constructor() {
        this.requests = createList<Attribute>();
        this.links = null;
        this.direct = new PairIndex();
        this.parameters = new PairIndex();
        this.marked = new PairIndex();
        this.argumentsList = createList<AttributeArgument>();
    }

    link(this: mut<Attributes>, links: owned<PairIndex>): void {
        this.links = move(links);
    }

    // The marked set is also the work list. Equal layouts are never keys.
    selected(subjects: mut<PairIndex>, result: mut<List<uint32>>): void {
        const links: borrow<PairIndex | null> = this.links;
        if (links === null) {
            throw new Error("Missing attribute subjects");
        }
        for (let i: uint32 = 0; i < subjects.count(); i += 1) {
            const from = subjects.leftAt(i);
            for (let j: uint32 = 0; ; j += 1) {
                const to = links.lookup(from, j);
                if (to === null) {
                    break;
                }
                subjects.insert(to, 0, 0);
            }
        }
        for (let i: uint32 = 0; i < this.count(); i += 1) {
            if (subjects.lookup(this.at(i).subject.node.position, 0) !== null) {
                appendRow(result, i);
            }
        }
    }

    count(): uint32 {
        return rowCount(this.requests);
    }
    at(index: uint32): borrow<Attribute, this> {
        return rowAt(this.requests, index);
    }

    text(request: Attribute): string {
        const value = this.argument(request, 0).value;
        if (is<string>(value)) {
            return value;
        }
        throw new Error("Expected a text attribute");
    }

    alignment(request: Attribute): uint32 {
        const value = this.argument(request, 0).value;
        if (is<string>(value)) {
            throw new Error("Expected an alignment");
        }
        return value.bits.word3;
    }

    find(subject: Origin, marker: CoreMarker): Attribute | null {
        const index = this.direct.lookup(subject.node.position, marker.index);
        return index === null ? null : this.at(index);
    }

    parameter(subject: Origin, position: uint32, marker: CoreMarker): Attribute | null {
        const slot = this.parameters.lookup(subject.node.position, position);
        if (slot === null) {
            return null;
        }
        const index = this.marked.lookup(slot, marker.index);
        return index === null ? null : this.at(index);
    }

    argument(request: Attribute, index: uint32): AttributeArgument {
        if (index >= request.count) {
            throw new Error("No such attribute argument");
        }
        return rowAt(this.argumentsList, request.first + index);
    }

    addInputs(this: mut<Attributes>, supplied: List<AttributeArgument>): Inputs {
        const first = rowCount(this.argumentsList);
        const count = rowCount(supplied);
        for (let i: uint32 = 0; i < count; i += 1) {
            appendRow(this.argumentsList, rowAt(supplied, i));
        }
        return new Inputs(first, count);
    }

    add(this: mut<Attributes>, request: Attribute): void {
        const core = request.core;
        const index = this.count();
        if (core !== null && request.member === "") {
            this.direct.insert(request.subject.node.position, core.index, index);
        }
        if (core !== null && request.parameter !== null) {
            const next = this.parameters.count();
            const slot = this.parameters.insert(request.subject.node.position, request.parameter, next);
            this.marked.insert(slot ?? next, core.index, index);
        }
        appendRow(this.requests, request);
    }
}
