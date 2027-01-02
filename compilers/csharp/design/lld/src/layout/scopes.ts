import { design } from "../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import type { Subject } from "@program/targets/parameters/subject";
import { type TypeId } from "@types/rows/type-rows";

/** [lld] A type as its declaration writes it, and as it is in the body to write. Both are walked together. */
export class Written implements ImplicitlyCopyable {
    readonly declared: TypeId | null;
    readonly type: TypeId;
    readonly scope: uint32;

    constructor(declared: TypeId | null, type: TypeId, scope: uint32) {
        design();
    }

    closed(type: TypeId): Written {
        design();
    }

    open(program: Program): boolean {
        design();
    }
}

export class NativeParameter implements ImplicitlyCopyable {
    readonly name: string;
    readonly policy: string;
    readonly declaration: uint32;
    readonly position: uint32;

    constructor(name: string, policy: string, declaration: uint32, position: uint32) {
        design();
    }
}

export class Scopes {
    constructor() {
        design();
    }

    open(this: mut<Scopes>, subject: Subject, names: owned<NativeParameter[]>): void {
        design();
    }

    openShape(this: mut<Scopes>, pattern: SharedShape, names: owned<NativeParameter[]>): void {
        design();
    }

    openVariables(this: mut<Scopes>, variables: owned<TypeId[]>, names: owned<NativeParameter[]>): void {
        design();
    }

    enter(this: mut<Scopes>, application: Written): uint32 {
        design();
    }

    resolved(program: Program, definitions: Definitions, written: Written): Written {
        design();
    }

    enterCall(this: mut<Scopes>, subject: Subject, actuals: owned<Written[]>): uint32 {
        design();
    }

    parameter(program: Program, written: Written): NativeParameter | null {
        design();
    }

    fixed(program: Program, written: Written): boolean {
        design();
    }

    actual(program: Program, definitions: Definitions, written: Written): Written | null {
        design();
    }
}

export function shapeOf(
    program: Program,
    definitions: Definitions,
    type: TypeId,
): origins<SharedShape | null, definitions> {
    design();
}

export function argumentAt(program: Program, owner: Written, position: uint32): Written {
    design();
}

export function shapeArgument(pattern: SharedShape, owner: Written, position: uint32): Written {
    design();
}
