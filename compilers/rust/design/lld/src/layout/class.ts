import type { FieldStorage } from "../tree/choices.js";
/** [lld]
 * Allocate one identity trait name for all requested type constants.
 * Keep structural question names indexed by the declared need.
 * Name an associated payload by its full declared pattern, never by a single observed arm.
 * Store the names of the applied constructor traits in native domain order.
 * Keep the name of each evaluation trait in shared order, distinct from source names.
 * Hold the allocated name of the local scalar read projection when required.
 * Allocate a separate Rust name for an application alias at its own module. This never redirects a position used for an open declaration.
 * Store the claimed names of static contracts in their selection order.
 * Owns: The struct of a class or a record: fields, what is derived.
 * Allow multiple type positions to name the same generic declaration.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Keep the optional local name of the foreign end marker alongside other generated type names.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Boxes } from "./box.js";
import type { TypeId } from "@types/rows/type-rows";

import type { UnionNames } from "./union.js";

export class StructNames {
    unions: UnionNames;
    contracts: List<string>;
    evaluations: List<string>;
    joins: List<string>;
    questions: List<string>;
    constructors: List<string>;
    typeKey: string;
    dispose: string;
    tryDispose: string;
    readForm: string;
    endMarker: string;
    /** [lld] The native associated marker of each consuming operation has its own local trait. */
    endRoute: string;
    tryEndRoute: string;
    constructor(count: uint32) {
        design();
    }

    alias(this: mut<StructNames>, id: TypeId, first: TypeId): void {
        design();
    }

    add(this: mut<StructNames>, type: TypeId, module: owned<string>, source: owned<string>, word: owned<string>): void {
        design();
    }

    /** [lld] Allocate an application alias without changing the family path. */
    apply(this: mut<StructNames>, id: TypeId, scope: owned<string>, word: owned<string>): void {
        design();
    }
    /** [lld] Return the application name or its qualified path when it exists. */
    application(id: TypeId, qualified: boolean): string | null {
        design();
    }

    /** Stem of the selected closed type, before Rust keyword escaping and scope collisions. */
    source(type: TypeId): borrow<string, this> {
        design();
    }

    name(type: TypeId): borrow<string, this> {
        design();
    }
    sibling(type: TypeId, name: string): string {
        design();
    }

    member(type: TypeId): string {
        design();
    }
    path(type: TypeId): string {
        design();
    }
}

export function nativeOwner(program: Program, id: TypeId): boolean {
    design();
}

export function identity(program: Program, id: TypeId): boolean {
    design();
}

/** [lld] The declaration, constructor and patterns agree on whether Rust needs an extra marker for reference identity. */
export function needsStride(program: Program, boxes: Boxes, id: TypeId): boolean {
    design();
}

/** [lld] True if the emitted value has exactly this number of parts. A native structure and a stored identity marker have further fields. */
export function wholeValue(program: Program, boxes: Boxes, type: TypeId, parts: uint32): boolean {
    design();
}

export class FieldName implements ImplicitlyCopyable {
    readonly owner: string;
    readonly source: string;
    readonly native: string;
    readonly storage: FieldStorage | null;
    constructor(owner: owned<string>, source: owned<string>, native: owned<string>, storage: owned<string>) {
        design();
    }
}

export function localField(position: uint32): string {
    design();
}

export function pointerClass(program: Program, id: TypeId): boolean {
    design();
}

export class FieldNames {
    readonly native: List<FieldName>;

    constructor(count: uint32, native: owned<List<FieldName>>) {
        design();
    }

    append(this: mut<FieldNames>, type: TypeId, word: string): void {
        design();
    }

    word(type: TypeId, position: uint32): string {
        design();
    }
}

export function nativeField(program: Program, paths: FieldNames, type: TypeId, position: uint32): FieldName | null {
    design();
}

/** [lld] Check a proposed marker name against the selected Rust field names. */
export function fieldTaken(program: Program, fields: FieldNames, type: TypeId, name: string): boolean {
    design();
}

export function fieldName(program: Program, names: FieldNames, type: TypeId, position: uint32): string {
    design();
}
