import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { Selection } from "@program/targets/control/select";
import type { OutputModules } from "../selection/modules.js";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Writer } from "../printer/writer.js";

export class Declaration {
    out: Writer;
    readonly prefix: string;
    labels: Uint32Vector;
    pending: IdList<TypeRow>;
    expanding: boolean;
    branded: Uint32Vector;
    brands: Writer;
    hasBrands: boolean;

    constructor(count: uint32, prefix: string) {
        design();
    }

    key(this: mut<Declaration>, i: uint32, first: boolean): void {
        design();
    }

    clear(this: mut<Declaration>): void {
        design();
    }

    reference(this: mut<Declaration>, type: TypeId): void {
        design();
    }
}

export function property(out: mut<Writer>, name: string): void {
    design();
}

/** [lld] Keep the selected alias and parameter names, qualify links from the current declaration file, and name private shapes and handles by their shared type. The quoted brand alone carries the identity code. */
export class PublicTypes {
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;

    constructor(program: Program, layout: Layout, root: ModuleId, selection: Selection, modules: OutputModules) {
        design();
    }

    local(prefix: string, name: string): string {
        design();
    }

    write(d: mut<Declaration>, type: TypeId): void {
        design();
    }

    expand(d: mut<Declaration>, type: TypeId): void {
        design();
    }

    definitions(d: mut<Declaration>): void {
        design();
    }

    location(d: mut<Declaration>, type: TypeId, i: uint32): void {
        design();
    }
}
