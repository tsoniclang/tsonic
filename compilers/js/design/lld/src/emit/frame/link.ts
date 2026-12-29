import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ConstantId } from "@core/storage/constant";
import type { DeliveryId, ExternalId, InstanceId, ModuleConstantId } from "@core/storage/key";
import { Refusal } from "@program/targets/refusal";
import type { Program, SourceSite } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { RuntimeFunction } from "../../runtime/catalog.js";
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

export class Link {
    tree: Tree;
    readonly links: borrow<Links, links>;
    subject: TypeId | null;

    constructor(program: Program, links: Links, file: uint32) {
        design();
    }

    item(this: mut<Link>, item: ModuleItem): void {
        design();
    }

    settled(binding: Id<Binding>): boolean {
        design();
    }

    settle(this: mut<Link>, binding: Id<Binding>): void {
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

    failurePlace(this: mut<Link>): Id<Expression> {
        design();
    }

    nativeError(this: mut<Link>, input: Id<Expression>): Id<Expression> {
        design();
    }

    site(this: mut<Link>): Id<Binding> {
        design();
    }

    taskFrame(this: mut<Link>, program: Program, id: InstanceId | null): Id<Expression> {
        design();
    }

    instance(this: mut<Link>, program: Program, id: InstanceId): Id<Binding> {
        design();
    }

    library(this: mut<Link>, target: LibraryExport, wanted: string): Id<Binding> {
        design();
    }

    external(this: mut<Link>, program: Program, id: ExternalId): Id<Binding> {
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
