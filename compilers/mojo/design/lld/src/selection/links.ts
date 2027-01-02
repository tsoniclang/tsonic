import type { ExternalForms } from "@program/targets/external-forms";
import type { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import { design } from "../../design.js";
import { type RuntimeRole } from "@source/facts";
import { NativeCalls } from "../layout/raising.js";
import { PairIndex } from "@base/identity/pair-index";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ExternalId } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { TypeId } from "@types/rows/type-rows";

export const convertNothing: uint32 = 0;
export const convertInt: uint32 = 1;
export const convertUInt: uint32 = 2;
export const convertTransfer: uint32 = 4;

export function conversionOf(name: string): uint32 {
    design();
}

export class FunctionLink implements ImplicitlyCopyable {
    readonly module: string;
    readonly owner: string | null;
    readonly name: string;
    readonly conversions: uint32;
    readonly raises: boolean;

    constructor(module: string, owner: string | null, name: string, conversions: uint32, raises: boolean) {
        design();
    }
}

export class RuntimeLink implements ImplicitlyCopyable {
    readonly role: RuntimeRole;
    readonly raises: boolean;

    constructor(role: RuntimeRole, raises: boolean) {
        design();
    }
}

export class ArchiveLink implements ImplicitlyCopyable {
    readonly symbol: string;

    constructor(symbol: string) {
        design();
    }
}

export class TypeLink implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string) {
        design();
    }
}

class Bound implements ImplicitlyCopyable {
    readonly row: uint32;
    readonly input: uint32;
    readonly trait: TypeLink;

    constructor(row: uint32, input: uint32, trait: TypeLink) {
        design();
    }
}

export class TypeBound {
    readonly id: string | uint32;
    readonly position: uint32;
    readonly trait: string;
    readonly path: List<uint32>;

    constructor(id: string | uint32, position: uint32, trait: string, path: owned<List<uint32>>) {
        design();
    }
}

export function argument(program: Program, site: External, bound: TypeBound): TypeId | null {
    design();
}

export class SuppliedLinks {
    bounds: List<Bound>;
    required: List<TypeBound>;
    explicit: PairIndex;
    ids: List<string>;
    rows: List<FunctionLink>;
    conversions: Uint32Vector;

    constructor() {
        design();
    }

    archive(this: mut<SuppliedLinks>, id: ExternalId): void {
        design();
    }

    verified(id: ExternalId): boolean {
        design();
    }

    trait(this: mut<SuppliedLinks>, id: string, name: string): void {
        design();
    }

    conforms(id: string, name: string): boolean {
        design();
    }

    add(this: mut<SuppliedLinks>, id: string, module: string, owner: string | null, name: string): void {
        design();
    }

    callback(this: mut<SuppliedLinks>, input: uint32, trait: TypeLink): void {
        design();
    }

    boundary(this: mut<SuppliedLinks>, form: string): void {
        design();
    }

    layoutQuery(position: uint32): boolean {
        design();
    }

    compatible(position: uint32, site: External): boolean {
        design();
    }

    convert(this: mut<SuppliedLinks>, conversion: uint32): void {
        design();
    }

    needs(this: mut<SuppliedLinks>, raises: boolean): void {
        design();
    }

    type(this: mut<SuppliedLinks>, id: string, link: TypeLink): void {
        design();
    }

    typeOf(id: string): TypeLink | null {
        design();
    }
}

export class Edge implements ImplicitlyCopyable {
    readonly type: uint32;
    readonly trait: TypeLink;
    readonly owned: boolean;
    readonly fresh: boolean;
    readonly name: string;

    constructor(type: uint32, trait: TypeLink, owned: boolean, fresh: boolean, name: string) {
        design();
    }

    matches(other: Edge): boolean {
        design();
    }
}

export class NativeParameter implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly dtype: boolean;

    constructor(type: TypeId, dtype: boolean) {
        design();
    }
}

export class FunctionLinks {
    edges: List<Edge>;

    constructor(program: Program, supplied: SuppliedLinks) {
        design();
    }

    add(this: mut<FunctionLinks>, id: ExternalId, link: FunctionLink | RuntimeLink | ArchiveLink): void {
        design();
    }

    bind(this: mut<FunctionLinks>, id: ExternalId, input: uint32, edge: Edge): boolean {
        design();
    }

    parameters(
        this: mut<FunctionLinks>,
        program: Program,
        id: ExternalId,
        supplied: SuppliedLinks,
        position: uint32,
    ): boolean {
        design();
    }

    parameter(id: ExternalId, position: uint32): NativeParameter | null {
        design();
    }

    /** [lld] Share identical native calls. The selected executor convention comes from shared. */
    uniform(program: Program, externals: IdList<ExternalKey>): ExternalForms {
        design();
    }

    deviceBound(this: mut<FunctionLinks>, id: ExternalId, input: uint32, trait: TypeLink): boolean {
        design();
    }

    missingDeviceCallback(program: Program, id: ExternalId): boolean {
        design();
    }

    deviceTrait(id: ExternalId, input: uint32): TypeLink {
        design();
    }

    edge(position: uint32): borrow<Edge, this> {
        design();
    }

    wrapper(id: ExternalId, input: uint32): string | null {
        design();
    }

    special(this: mut<FunctionLinks>, program: Program, id: ExternalId, supplied: SuppliedLinks): string | null {
        design();
    }

    selectType(this: mut<FunctionLinks>, program: Program, supplied: SuppliedLinks, key: TypeId): string | null {
        design();
    }

    addType(this: mut<FunctionLinks>, type: uint32, link: TypeLink): void {
        design();
    }

    translates(id: ExternalId): boolean {
        design();
    }

    raises(id: ExternalId): boolean {
        design();
    }

    at(id: ExternalId): FunctionLink {
        design();
    }

    binding(id: ExternalId): FunctionLink | RuntimeLink | ArchiveLink {
        design();
    }

    conversion(link: FunctionLink, position: uint32): uint32 {
        design();
    }

    type(type: uint32): TypeLink {
        design();
    }

    calls(): NativeCalls {
        design();
    }
}
