/** [lld]
 * Owns: what an evaluation can ask about a type: rows for classes and unions, and for each call of `ast` whose AST it
 *   is
 * Must not: know a declaration
 */

import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypeId } from "./type-rows.js";

export class DescribedField implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;

    constructor(name: owned<string>, type: TypeId) {
        design();
    }
}

export class DescribedInput implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;
    readonly owned: boolean;
    readonly rest: boolean;

    constructor(name: owned<string>, type: TypeId, owned: boolean, rest: boolean) {
        design();
    }
}

export class Construction {
    readonly inputs: List<DescribedInput>;
    readonly missing: List<DescribedField>;

    constructor(inputs: owned<List<DescribedInput>>, missing: owned<List<DescribedField>>) {
        design();
    }
}

export class ClassFlags implements ImplicitlyCopyable {
    readonly hidden: boolean;
    readonly drop: boolean;
    readonly finish: boolean;

    constructor(hidden: boolean, drop: boolean, finish: boolean) {
        design();
    }
}

export class DescribedClass {
    readonly fields: List<DescribedField>;
    readonly construction: Construction | null;
    readonly flags: ClassFlags;

    constructor(fields: owned<List<DescribedField>>, construction: owned<Construction | null>, flags: ClassFlags) {
        design();
    }
}

export class DescribedUnion {
    readonly members: List<TypeId>;
    readonly absent: boolean;

    constructor(members: owned<List<TypeId>>, absent: boolean) {
        design();
    }
}

export class DescribedCall implements ImplicitlyCopyable {
    readonly result: TypeId;
    readonly subject: TypeId | null;

    constructor(result: TypeId, subject: TypeId | null) {
        design();
    }
}

export class Descriptions {
    constructor() {
        design();
    }

    show(this: mut<Descriptions>, type: TypeId): void {
        design();
    }
    shows(type: TypeId): boolean {
        design();
    }

    hasClass(type: TypeId): boolean {
        design();
    }

    addClass(this: mut<Descriptions>, type: TypeId, row: owned<DescribedClass>): void {
        design();
    }

    classOf(type: TypeId): borrow<DescribedClass, this> {
        design();
    }

    hasUnion(type: TypeId): boolean {
        design();
    }

    addUnion(this: mut<Descriptions>, type: TypeId, row: owned<DescribedUnion>): void {
        design();
    }

    unionOf(type: TypeId): borrow<DescribedUnion, this> {
        design();
    }

    addCall(this: mut<Descriptions>, operation: uint32, row: DescribedCall): void {
        design();
    }

    callOf(operation: uint32): DescribedCall | null {
        design();
    }
}
