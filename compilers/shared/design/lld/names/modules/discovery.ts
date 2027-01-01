/** [lld]
 * Data and work: Reached modules, parsed files, their requests, and the order of the files at the end
 * Displace private dependencies before requesting the imports of a common form. Selected files keep every field.
 * Excludes: reading rows of the caller
 * Close requested catalog imports before name resolution. lang:all requests lang:capabilities,
 * which requests lang:arithmetic. Resolve the ordinary edges to those files once. No other catalog
 * depends on a project file. Keep AST withdrawal independent of this graph.
 */

import { design } from "../../design.js";
import { Reports } from "../../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Catalog } from "../../source/catalog.js";
import type { Items } from "../../source/items.js";
import { type ModuleId } from "../../source/project.js";
import { Span } from "../../source/span.js";
import { ModuleList } from "../../syntax/nodes/declaration.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { Syntax } from "../../syntax/tree/tree.js";
import { type SlashSetting } from "../bindings/ambient.js";
import type { Closure } from "../bindings/closure.js";
import { type AddressId, type ModulePaths } from "./paths.js";

export type Request = AddressId | ModuleId | null;

export class AmbientRequest implements ImplicitlyCopyable {
    readonly address: AddressId | null;
    readonly owner: string;
    readonly specifier: string;
    readonly place: Span;

    constructor(address: AddressId | null, owner: owned<string>, specifier: owned<string>, place: Span) {
        design();
    }
}

export class SlashRequest implements ImplicitlyCopyable {
    readonly address: AddressId | null;
    readonly setting: SlashSetting;

    constructor(address: AddressId | null, setting: SlashSetting) {
        design();
    }
}

export class Discovery {
    constructor() {
        design();
    }

    fileCount(): uint32 {
        design();
    }
    file(position: owned<uint32>): borrow<ParsedFile, this> {
        design();
    }
    request(file: uint32, slot: uint32): Request {
        design();
    }
    follows(file: uint32, list: ModuleList, link: uint32): boolean {
        design();
    }

    selectFile(this: mut<Discovery>, position: owned<uint32>): mut<ParsedFile, this> {
        design();
    }

    beforeSelection(this: mut<Discovery>, position: uint32): void {
        design();
    }

    activeUses(this: mut<Discovery>, paths: ModulePaths): void {
        design();
    }

    waitingCount(): uint32 {
        design();
    }
    waitingAt(position: uint32): AddressId {
        design();
    }

    slashCount(): uint32 {
        design();
    }
    slashAt(position: uint32): SlashRequest {
        design();
    }

    slash(this: mut<Discovery>, setting: SlashSetting): void {
        design();
    }

    ambientCount(): uint32 {
        design();
    }
    ambientAt(position: uint32): borrow<AmbientRequest, this> {
        design();
    }

    ambient(
        this: mut<Discovery>,
        owner: string,
        specifier: string | null,
        place: Span,
        paths: mut<ModulePaths>,
        reports: mut<Reports>,
    ): void {
        design();
    }

    begin(this: mut<Discovery>, id: ModuleId): void {
        design();
    }

    include(this: mut<Discovery>, id: ModuleId): void {
        design();
    }

    advance(this: mut<Discovery>, catalog: mut<Catalog>, paths: mut<ModulePaths>, reports: mut<Reports>): boolean {
        design();
    }

    close(
        this: mut<Discovery>,
        catalog: Catalog,
        paths: ModulePaths,
        closure: mut<Closure>,
        items: owned<Items>,
        reports: mut<Reports>,
    ): Syntax | null {
        design();
    }
}
