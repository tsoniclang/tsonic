import { design } from "../../design.js";
import { type Operations } from "./operation.js";
import { type TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import type { ExpressionRef } from "@core/bodies/structure";
import type { ExternalKey, InstanceKey, RequirementKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { type SelectedBody } from "@program/targets/control/bodies";
import type { Definitions, Representatives } from "@program/targets/definitions";
import type { Selection } from "@program/targets/publication/select";
import type { AppliedPolicies } from "./applied.js";
import type { OpenCall } from "./contracts.js";
import { Written } from "../scopes.js";
import { StoredForms } from "./stored.js";

export class Routines {
    readonly groups: Representatives;

    constructor(program: Program, selected: Selection, definitions: Definitions, operations: owned<Operations>) {
        design();
    }

    operation(target: Id<ExternalKey>): uint32 | null {
        design();
    }

    omits(declaration: uint32, position: uint32): boolean {
        design();
    }

    spells(program: Program, definitions: Definitions, written: Written): boolean {
        design();
    }

    requirement(program: Program, source: Definitions, id: Id<InstanceKey>, ref: ExpressionRef): RequirementKey | null {
        design();
    }

    member(program: Program, key: RequirementKey): uint32 {
        design();
    }

    openCall(member: uint32): borrow<OpenCall | null, this> {
        design();
    }

    sample(member: uint32): Id<InstanceKey> | null {
        design();
    }

    policies(): borrow<AppliedPolicies, this> {
        design();
    }

    answering(member: uint32): uint32 {
        design();
    }

    answer(type: TypeId, member: uint32): uint32 | null {
        design();
    }

    hooked(program: Program, definitions: Definitions, type: TypeId): boolean {
        design();
    }

    first(number: uint32): uint32 {
        design();
    }

    needsExecutor(selected: Selection, number: uint32): boolean {
        design();
    }

    optionalExecutor(number: uint32): boolean {
        design();
    }

    open(number: uint32): boolean {
        design();
    }

    chosen(target: Id<InstanceKey>): Id<InstanceKey> | null {
        design();
    }

    suffix(number: uint32): string {
        design();
    }

    applied(body: SelectedBody): boolean {
        design();
    }

    separate(body: SelectedBody): boolean {
        design();
    }

    body(selected: Selection, number: uint32): borrow<SelectedBody, this | selected> {
        design();
    }
}

function separate(
    program: Program,
    selected: Selection,
    groups: Representatives,
    stored: StoredForms,
    closed: mut<Uint32Vector>,
): boolean {
    design();
}

function written(program: Program, selected: Selection, number: uint32, closed: Uint32Vector): uint32 | null {
    design();
}
