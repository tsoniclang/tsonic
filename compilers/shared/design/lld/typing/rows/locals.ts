/** [lld]
 * Owns: Binding identity, declared type and mutability
 * Excludes: Definite installation
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { LocalValue, type ParameterValue } from "../../names/declarations/symbol.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

export class Local implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly name: string | null;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly mutable: boolean;

    constructor(site: NodeId, name: owned<string | null>, type: TypeId, content: PassingMode, mutable: boolean) {
        design();
    }
}

export type LocalId = Id<Local>;

export class Outside implements ImplicitlyCopyable {
    readonly source: LocalId;
    readonly parameter: boolean;

    constructor(source: LocalId, parameter: boolean) {
        design();
    }
}

export class Locals {
    constructor() {
        design();
    }

    receiver(this: mut<Locals>, local: Local): void {
        design();
    }

    moduleReceiver(this: mut<Locals>, local: Local): void {
        design();
    }

    self(): LocalId | null {
        design();
    }

    input(this: mut<Locals>, local: Local): LocalId {
        design();
    }

    parameter(this: mut<Locals>, site: NodeId, local: Local): void {
        design();
    }

    omit(this: mut<Locals>, local: Local): void {
        design();
    }

    isOmitted(id: LocalId): boolean {
        design();
    }

    keep(this: mut<Locals>, id: LocalId): void {
        design();
    }
    kept(): borrow<IdList<Local>> {
        design();
    }

    enclose(this: mut<Locals>, value: LocalValue | ParameterValue | null, local: Local, outside: Outside): LocalId {
        design();
    }

    written(slot: uint32): LocalId {
        design();
    }

    outside(id: LocalId): Outside | null {
        design();
    }

    isParameter(id: LocalId): boolean {
        design();
    }

    declare(this: mut<Locals>, statement: NodeId, local: Local): LocalId {
        design();
    }

    hide(this: mut<Locals>, local: Local): LocalId {
        design();
    }

    refuse(this: mut<Locals>, statement: NodeId): void {
        design();
    }

    settled(site: NodeId): boolean {
        design();
    }

    refused(value: LocalValue | ParameterValue): boolean {
        design();
    }

    mark(): uint32 {
        design();
    }

    discardFrom(this: mut<Locals>, count: uint32, mark: uint32): void {
        design();
    }

    resolve(value: LocalValue | ParameterValue): LocalId | null {
        design();
    }

    parameterCount(): uint32 {
        design();
    }
    first(): uint32 {
        design();
    }
    count(): uint32 {
        design();
    }
    at(id: LocalId): borrow<Local, this> {
        design();
    }
}
