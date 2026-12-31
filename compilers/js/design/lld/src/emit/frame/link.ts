import type { TypeNames } from "@program/types/public-names";
import { design } from "../../../design.js";
import type { Stored } from "./address.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ConstantId } from "@core/storage/constant";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "@core/storage/key";
import type { SourceSite, Program } from "@program/rows/program";
import { type owned, type borrow, type mut, type uint32 } from "@platform/core";
import { type List } from "@platform/list";
import { Refusal } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { type RuntimeFunction } from "../../runtime/catalog.js";
import type { RuntimeFiles } from "../../runtime/files.js";
import { type LibraryExport } from "../../selection/library.js";
import { type Links } from "../../selection/links.js";
import { Binding } from "../../tree/binding.js";
import { type Expression } from "../../tree/expression.js";
import { type ModuleItem } from "../../tree/module.js";
import { Tree } from "../../tree/tree.js";
import { invoke } from "./expression.js";

type ItemId = InstanceId | ModuleConstantId;

/** [lld] Use the selected declaration or constant site for the start of a module item. */
export function itemSite(program: Program, item: ItemId): SourceSite {
    design();
}

/** [lld] A native function expression whose separately selected body still needs writing. */
export class ClosureSite {
    /** [lld] Selected host number for writeBody. */
    readonly number: uint32;
    /** [lld] Reserved native expression bearing its creation mark. */
    readonly expression: Id<Expression>;
    /** [lld] Depth at the enclosing creation, before entering the nested root. */
    readonly depth: uint32;
    /** [lld] One native value or base and key per evaluated capture, in signature order. */
    readonly captures: List<Stored>;
    /** [lld] Owned environment still pending transfer to a consuming body. Absent when the body repeats or there is nothing to release. */
    readonly pending: Id<Binding> | null;

    /** [lld] Keep only native references and the body number. */
    constructor(
        number: uint32,
        expression: Id<Expression>,
        depth: uint32,
        captures: owned<List<Stored>>,
        pending: Id<Binding> | null,
    ) {
        design();
    }
}

/** [lld] Read only the selected site's source comments and attach the requested edge to the native tree. */
export function annotate(tree: mut<Tree>, program: Program, site: SourceSite, place: uint32, position: uint32): void {
    design();
}

export class Link {
    tree: Tree;
    readonly links: borrow<Links, links>;
    subject: TypeId | null;

    /** [lld] Name copy, release and step helpers from the shared type name, retaining one helper per needed operation and type. */
    constructor(program: Program, links: Links, file: uint32, names: TypeNames) {
        design();
    }

    item(this: mut<Link>, item: ModuleItem): void {
        design();
    }

    begin(this: mut<Link>, program: Program, item: ItemId): void {
        design();
    }

    /** [lld] Mark the exact original source range. Restore the parent mark after each child. */
    from(this: mut<Link>, program: Program, site: SourceSite): void {
        design();
    }

    cause(): ItemId | null {
        design();
    }

    refuse(this: mut<Link>, message: string): void {
        design();
    }

    /** [lld] Attach a target limit to the original site, even inside nested closures. */
    limit(this: mut<Link>, message: string, site: SourceSite): void {
        design();
    }

    /** [lld] Preserve the first located promise delivery refusal together with the active instance. */
    report(this: mut<Link>, issue: Refusal | null): void {
        design();
    }

    refusal(program: Program): Refusal | null {
        design();
    }

    runtime(this: mut<Link>, needed: RuntimeFunction): Id<Binding> {
        design();
    }

    invoke(this: mut<Link>, needed: RuntimeFunction, inputs: IdList<Expression>): Id<Expression> {
        design();
    }

    invoke1(this: mut<Link>, needed: RuntimeFunction, input: Id<Expression>): Id<Expression> {
        design();
    }

    /** [lld] Translate the exception alone, preserving identity and provider data. */
    nativeError(this: mut<Link>, input: Id<Expression>): Id<Expression> {
        design();
    }

    /** [lld] One named private binding per used nonzero layout tag. Use the local spelling of the arm while retaining its numeric ABI. */
    tag(this: mut<Link>, arm: TypeId, number: uint32): Id<Expression> {
        design();
    }

    /** [lld] Queue the native function expression at its actual creation site after all capture observations. */
    requestClosure(this: mut<Link>, site: owned<ClosureSite>): void {
        design();
    }

    /** [lld] Select the next unfilled native function. Expose its inherited depth and captures until it is complete. */
    nextClosure(this: mut<Link>): uint32 | null {
        design();
    }

    /** [lld] The current lexical creation, absent for an ordinary definition. */
    creation(): borrow<ClosureSite | null, this> {
        design();
    }

    /** [lld] Reference the selected driver function for the task frame or subscription installer. */
    driverFunction(this: mut<Link>, program: Program, id: InstanceId | null): Id<Expression> {
        design();
    }

    /** [lld] Intern the local or imported binding for the selected instance. Prefer the shared import spelling in the using module, also for constants, types and native names. */
    instance(this: mut<Link>, program: Program, id: InstanceId): Id<Binding> {
        design();
    }

    /** [lld] Return the stable ES name for the exact selected host number. */
    host(this: mut<Link>, program: Program, number: uint32): Id<Binding> {
        design();
    }

    library(this: mut<Link>, target: LibraryExport, wanted: string): Id<Binding> {
        design();
    }

    /** [lld] Use the import for unchanged native calls without failure translation. In this module share a guard by supplied declaration only for direct calls with unchanged representation and matching place positions, result convention and no executor. Never register another application's guard in the table of function values. */
    external(this: mut<Link>, program: Program, id: ExternalId, callOnly: boolean): Id<Binding> {
        design();
    }

    constantBinding(this: mut<Link>, program: Program, id: ModuleConstantId): Id<Binding> {
        design();
    }

    constant(this: mut<Link>, program: Program, id: ModuleConstantId): Id<Expression> {
        design();
    }

    copy(this: mut<Link>, type: TypeId): Id<Binding> {
        design();
    }

    release(this: mut<Link>, type: TypeId): Id<Binding> {
        design();
    }

    step(this: mut<Link>, type: TypeId): Id<Binding> {
        design();
    }

    view(this: mut<Link>, id: DeliveryId, name: string): Id<Binding> {
        design();
    }

    object(this: mut<Link>, type: TypeId): Id<Binding> {
        design();
    }

    record(this: mut<Link>, type: TypeId, taking: boolean): Id<Binding> {
        design();
    }

    value(this: mut<Link>, id: ConstantId): Id<Binding> {
        design();
    }

    nextRelease(this: mut<Link>): TypeId | null {
        design();
    }
    nextStep(this: mut<Link>): TypeId | null {
        design();
    }
    nextCopy(this: mut<Link>): TypeId | null {
        design();
    }
    nextExternal(this: mut<Link>): ExternalId | null {
        design();
    }
    nextObject(this: mut<Link>): TypeId | null {
        design();
    }
    nextRecord(this: mut<Link>, taking: boolean): TypeId | null {
        design();
    }
    nextView(this: mut<Link>): DeliveryId | null {
        design();
    }
    nextValue(this: mut<Link>): ConstantId | null {
        design();
    }

    needs(files: mut<RuntimeFiles>): void {
        design();
    }

    finish(this: mut<Link>): void {
        design();
    }
}
