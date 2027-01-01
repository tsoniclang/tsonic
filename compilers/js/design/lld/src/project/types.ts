import { TextIndex } from "@base/text/text-index";
import { design } from "../../design.js";
import { IdList } from "@base/identity/list";
import type { Selection } from "@program/targets/publication/select";
import type { OutputModules } from "../selection/modules.js";
import { type Uint32Vector } from "@base/identity/uint32-vector";
import { type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import { type TypeId, type TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { Writer } from "../printer/writer.js";

/** [lld] Apply the fixed type spelling of a reserved alias, preserving its public spelling in exports. Keep generated names distinct from authored ones in this declaration scope. */
export function claim(names: mut<TextIndex>, stem: string): uint32 {
    design();
}

/** [lld] One independent type parameter for each mutable location. Number keys only when necessary and reserve existing type and argument names first. */
export class Keys {
    constructor(count: uint32, reserved: TextIndex) {
        design();
    }

    type(index: uint32): string {
        design();
    }
}

export class Declaration {
    out: Writer;
    locals: TextIndex;
    handleNames: TextIndex;
    labels: Uint32Vector;
    pending: IdList<TypeRow>;
    expanding: boolean;
    branded: Uint32Vector;
    brands: Writer;
    hasBrands: boolean;

    constructor(count: uint32) {
        design();
    }

    key(this: mut<Declaration>, name: string, first: boolean): void {
        design();
    }

    clear(this: mut<Declaration>): void {
        design();
    }

    reference(this: mut<Declaration>, type: TypeId, name: string): void {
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

    local(name: string): string {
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

    location(d: mut<Declaration>, type: TypeId, key: string, name: string): void {
        design();
    }
}
