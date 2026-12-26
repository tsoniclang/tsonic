// Declaration attributes belong to source identities. No executable operation refers to them.
import { PairIndex } from "../../base/identity/pair-index.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Scalar } from "../../types/domains/value.js";

export class AttributeSubject implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly origin: Origin;
    readonly place: string;
    readonly member: string;
    readonly parameter: uint32 | null;

    constructor(declaration: DeclarationId, origin: Origin, place: string, member: string, parameter: uint32 | null) {
        this.declaration = declaration;
        this.origin = origin;
        this.place = place;
        this.member = member;
        this.parameter = parameter;
    }
}

export class AttributeArgument implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string | Scalar;
    readonly site: Origin;

    constructor(name: string, value: string | Scalar, site: Origin) {
        this.name = name;
        this.value = value;
        this.site = site;
    }
}

export class Attribute implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly subject: Origin;
    readonly place: string;
    readonly member: string;
    readonly parameter: uint32 | null;
    readonly site: Origin;
    readonly marker: string;
    readonly library: boolean;
    readonly first: uint32;
    readonly count: uint32;
    private readonly value: string | Scalar | null;

    constructor(target: AttributeSubject, site: Origin, marker: string, library: boolean, inputs: Inputs) {
        this.declaration = target.declaration;
        this.subject = target.origin;
        this.place = target.place;
        this.member = target.member;
        this.parameter = target.parameter;
        this.site = site;
        this.marker = marker;
        this.library = library;
        this.first = inputs.first;
        this.count = inputs.count;
        this.value = inputs.value;
    }

    text(): string {
        const value = this.value;
        if (is<string>(value)) return value;
        throw new Error("Expected a text attribute");
    }

    alignment(): uint32 {
        const value = this.value;
        if (value === null || is<string>(value)) throw new Error("Expected an alignment");
        return value.bits.low;
    }
}

export class Inputs implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly value: string | Scalar | null;

    constructor(first: uint32, count: uint32, value: string | Scalar | null) {
        this.first = first;
        this.count = count;
        this.value = value;
    }
}

function code(marker: string): uint32 {
    if (marker === "inline") return 1;
    if (marker === "align") return 2;
    if (marker === "cname") return 3;
    return marker === "deprecated" ? 4 : 0;
}

export class Attributes {
    private requests: List<Attribute>;
    private direct: PairIndex;
    private argumentsList: List<AttributeArgument>;

    constructor() {
        this.requests = createList<Attribute>();
        this.direct = new PairIndex();
        this.argumentsList = createList<AttributeArgument>();
    }

    count(): uint32 { return rowCount(this.requests); }
    at(index: uint32): Attribute { return rowAt(this.requests, index); }

    find(subject: Origin, marker: string): Attribute | null {
        const index = this.direct.lookup(subject.node.position, code(marker));
        return index === null ? null : this.at(index);
    }

    argument(request: Attribute, index: uint32): AttributeArgument {
        if (index >= request.count) throw new Error("No such attribute argument");
        return rowAt(this.argumentsList, request.first + index);
    }

    addInputs(this: mut<Attributes>, supplied: List<AttributeArgument>): Inputs {
        const first = rowCount(this.argumentsList);
        const count = rowCount(supplied);
        for (let i: uint32 = 0; i < count; i += 1) appendRow(this.argumentsList, rowAt(supplied, i));
        return new Inputs(first, count, count === 0 ? null : rowAt(supplied, 0).value);
    }

    add(this: mut<Attributes>, request: Attribute): void {
        if (!request.library && request.member === "") this.direct.insert(request.subject.node.position, code(request.marker), this.count());
        appendRow(this.requests, request);
    }
}
