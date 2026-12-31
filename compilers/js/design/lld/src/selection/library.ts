import type { Selection } from "@program/targets/control/select";
import { design } from "../../design.js";
import { type RuntimeRole } from "@source/facts";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ExternalId } from "@core/storage/key";
import type { JavaScriptRequest } from "./request.js";
import { type List } from "@platform/list";
import type { External } from "@program/rows/boundary";
import { Refusal } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { type Shapes } from "../layout/model/shape.js";
import type { FloatLiteral, Keyword, TextLiteral, TruthLiteral } from "../tree/literal.js";
import { type Conversion, ConversionCheck, Conversions } from "./conversion.js";
import { type RuntimeFunction } from "../runtime/catalog.js";
import { NativeValues } from "./native.js";

class LinkForm implements ImplicitlyCopyable {
    readonly label: string;
    readonly native: boolean;

    constructor(label: string, native: boolean) {
        this.label = label;
        this.native = native;
    }

    same(other: LinkForm): boolean {
        design();
    }
}

class LinkAccess implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: LinkAccess): boolean {
        design();
    }
}

export type { LinkAccess, LinkForm };

export const formNative = new LinkForm("native", true);
export const formNativeNew = new LinkForm("native new", true);
export const formNew = new LinkForm("new", false);
export const formRead = new LinkForm("read", false);
export const formWrite = new LinkForm("write", false);
export const formMake = new LinkForm("make", false);

export const accessNamed = new LinkAccess("named");
export const accessMember = new LinkAccess("member");
export const accessObject = new LinkAccess("object");

export function formOf(text: string): LinkForm {
    design();
}

export function accessOf(text: string): LinkAccess {
    design();
}

export class LibraryExport implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly access: LinkAccess;
    readonly name: string;

    constructor(specifier: string, access: LinkAccess, name: string) {
        design();
    }
}

export class FunctionLink implements ImplicitlyCopyable {
    readonly id: string;
    readonly form: LinkForm;
    readonly target: LibraryExport;
    readonly member: string | null;
    readonly owner: uint32;

    constructor(id: string, form: LinkForm, target: LibraryExport, member: string | null, owner: uint32) {
        design();
    }

    constructs(): boolean {
        design();
    }
}

export type Fixed = TextLiteral | FloatLiteral | TruthLiteral | Keyword;

export class FieldLink implements ImplicitlyCopyable {
    readonly name: string;
    readonly optional: boolean;
    readonly fixed: Fixed | null;
    readonly owner: uint32;

    constructor(name: string, optional: boolean, fixed: Fixed | null, owner: uint32) {
        design();
    }
}

export class ObjectLink implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly last: uint32;

    constructor(first: uint32, last: uint32) {
        design();
    }
}

export class SuppliedLinks {
    functions: List<FunctionLink>;
    fields: List<FieldLink>;
    objects: List<string>;
    starts: Uint32Vector;
    conversions: List<Conversion>;
    owners: Uint32Vector;

    constructor() {
        design();
    }

    end(owner: uint32): uint32 {
        design();
    }

    add(this: mut<SuppliedLinks>, id: string, form: LinkForm, target: LibraryExport): void {
        design();
    }

    inside(this: mut<SuppliedLinks>, name: string): void {
        design();
    }

    convert(this: mut<SuppliedLinks>, conversion: Conversion): void {
        design();
    }

    object(this: mut<SuppliedLinks>, id: string): void {
        design();
    }

    field(this: mut<SuppliedLinks>, name: string, optional: boolean, fixed: Fixed | null): void {
        design();
    }
}

export function places(program: Program, external: External): uint32 {
    design();
}

export class FunctionLinks {
    conversions: Conversions;
    readonly native: NativeValues;

    constructor(program: Program, selection: Selection, shapes: Shapes, supplied: SuppliedLinks) {
        design();
    }

    at(external: ExternalId): FunctionLink {
        design();
    }

    /** [lld] Check for a named native function that takes every argument and gives its result unchanged. The caller separately accounts for failure translation. */
    forwarding(program: Program, id: ExternalId): boolean {
        design();
    }

    field(position: uint32): FieldLink {
        design();
    }

    object(id: string | null): ObjectLink {
        design();
    }

    add(
        this: mut<FunctionLinks>,
        external: ExternalId,
        supplied: SuppliedLinks,
        position: uint32,
        values: uint32,
    ): boolean {
        design();
    }

    fits(
        program: Program,
        shapes: Shapes,
        external: External,
        link: FunctionLink,
        check: mut<ConversionCheck>,
    ): boolean {
        design();
    }

    first(owner: uint32): uint32 {
        design();
    }
}

export function needsAdapter(key: RuntimeRole): boolean {
    design();
}

export function provided(key: RuntimeRole): RuntimeFunction | null {
    design();
}

export function runtimeProblem(external: External): string | null {
    design();
}

/** [lld] Validate each demanded external at its public identity and calling convention before emission. */
export function selectLinks(
    request: JavaScriptRequest,
    shapes: Shapes,
    supplied: SuppliedLinks,
): FunctionLinks | Refusal {
    design();
}

export function providerRefusal(request: JavaScriptRequest, position: uint32, message: string): Refusal {
    design();
}
