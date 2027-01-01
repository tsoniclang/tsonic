/** [lld]
 * Owns: the requests and lookup by the origin of a closed declaration
 * Leaves to others: emission
 */

import { design } from "../../design.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { CoreMarker } from "../../names/declarations/core.js";
import type { AttributePlace } from "../../source/facts.js";
import type { Origin } from "../../core/storage/origin.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";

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
        design();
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
        design();
    }
}

export class AttributeArgument implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string | Scalar;
    readonly site: Origin;

    constructor(name: owned<string>, value: string | Scalar, site: Origin) {
        design();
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
        design();
    }
}

export class Inputs implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}

export class Attributes {
    constructor() {
        design();
    }

    link(this: mut<Attributes>, links: owned<PairIndex>): void {
        design();
    }

    selected(subjects: mut<PairIndex>, result: mut<List<uint32>>): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(index: uint32): borrow<Attribute, this> {
        design();
    }

    text(request: Attribute): string {
        design();
    }

    alignment(request: Attribute): uint32 {
        design();
    }

    find(subject: Origin, marker: CoreMarker): Attribute | null {
        design();
    }

    parameter(subject: Origin, position: uint32, marker: CoreMarker): Attribute | null {
        design();
    }

    argument(request: Attribute, index: uint32): AttributeArgument {
        design();
    }

    addInputs(this: mut<Attributes>, supplied: List<AttributeArgument>): Inputs {
        design();
    }

    add(this: mut<Attributes>, request: Attribute): void {
        design();
    }
}
