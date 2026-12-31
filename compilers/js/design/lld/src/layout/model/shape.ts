import { design } from "../../../design.js";
import { NativeSlots } from "@source/facts";
import type { ResultMode } from "@types/rows/origins";
import { type TypeId } from "@types/rows/type-rows";
import { type Library, NumericDomain } from "@names/declarations/standard";
import type { ClassForm, Field } from "@core/storage/layout";
import type { ProgramPool, Run } from "@core/storage/run";
import type { Program } from "@program/rows/program";
import type { Types } from "@types/formation/formation";
import { type ImplicitlyCopyable, type uint32 } from "@platform/core";

class Form implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Form): boolean {
        design();
    }
}

export type { Form };

export const formNull = new Form("null");
export const formNumber = new Form("number");
export const formBigInt = new Form("bigint");
export const formBoolean = new Form("boolean");
export const formString = new Form("string");
export const formFunction = new Form("function");
export const formObject = new Form("object");

export class PlainShape implements ImplicitlyCopyable {
    readonly form: Form;
    readonly name: string;

    constructor(form: Form, name: string) {
        design();
    }
}

export class NumberShape implements ImplicitlyCopyable {
    readonly domain: NumericDomain;

    constructor(domain: NumericDomain) {
        design();
    }
}

export class ObjectShape implements ImplicitlyCopyable {
    readonly fields: Run<Field, ProgramPool>;
    readonly form: ClassForm | null;

    constructor(fields: Run<Field, ProgramPool>, form: ClassForm | null) {
        design();
    }

    external(): string | null {
        design();
    }
}

export class ArrayShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly length: uint32;
    readonly packed: boolean;

    readonly half: boolean;

    constructor(element: TypeId, length: uint32, packed: boolean, half: boolean) {
        design();
    }
}

export class ListShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly packed: boolean;

    constructor(element: TypeId, packed: boolean) {
        design();
    }
}

export class SliceShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly packed: boolean;

    constructor(element: TypeId, packed: boolean) {
        design();
    }
}

export class HandleShape implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class FunctionShape implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ViewShape implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class ResourceShape implements ImplicitlyCopyable {
    readonly library: Library;
    readonly payload: TypeId | null;

    constructor(library: Library, payload: TypeId | null) {
        design();
    }
}

export class UnionShape implements ImplicitlyCopyable {
    readonly count: uint32;
    readonly tagged: boolean;
    readonly nullable: boolean;

    constructor(count: uint32, tagged: boolean, nullable: boolean) {
        design();
    }
}

export type Shape =
    | PlainShape
    | NumberShape
    | HandleShape
    | ObjectShape
    | ArrayShape
    | ListShape
    | SliceShape
    | FunctionShape
    | ViewShape
    | ResourceShape
    | UnionShape;

export function wide(domain: NumericDomain): boolean {
    design();
}

export function width(domain: NumericDomain): uint32 {
    design();
}

function nullable(types: Types, union: TypeId): boolean {
    design();
}

export const locations = new NativeSlots(true, false, true, true, true);

export function replaceable(types: Types, type: TypeId, mode: ResultMode): boolean {
    design();
}

export function plain(program: Program, type: TypeId): boolean {
    design();
}

export class Shapes {
    constructor(program: Program) {
        design();
    }

    closed(type: TypeId): boolean {
        design();
    }

    at(type: TypeId): Shape {
        design();
    }

    object(type: TypeId): ObjectShape {
        design();
    }

    form(type: TypeId): Form {
        design();
    }

    tagged(type: TypeId): boolean {
        design();
    }

    encloses(union: TypeId, arm: TypeId): boolean {
        design();
    }

    nullable(type: TypeId): boolean {
        design();
    }
}
