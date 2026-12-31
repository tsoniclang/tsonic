import { design } from "../../design.js";
import type { InstanceId, ModuleConstantId } from "@core/storage/key";
import { type List } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { JavaScriptRequest } from "./request.js";
import type { ModuleId } from "@source/project";
import { type borrow, type ImplicitlyCopyable, type owned, type uint32 } from "@platform/core";
import type { FunctionLinks } from "./library.js";
import type { Layout } from "../layout/layout.js";
import type { OutputModules } from "./modules.js";

export class ImportLink implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly name: string;

    constructor(specifier: string, name: string) {
        design();
    }
}

export class ExportLink implements ImplicitlyCopyable {
    readonly target: InstanceId | ModuleConstantId;
    readonly name: string;

    constructor(target: InstanceId | ModuleConstantId, name: string) {
        design();
    }
}
export function constantName(program: Program, id: ModuleConstantId): string {
    design();
}

/** [lld] Assign ES bindings from selected definitions, public names and original module identities. */
export class Links {
    /** [lld] Use the selected class name for constructors and the selected instance name for functions. Resolve module references from the importing file by the selected result type for a constructor or by declaration origin for a function. Public aliases stay separate. */
    localName(program: Program, from: ModuleId, id: InstanceId): string {
        design();
    }

    readonly modules: OutputModules;
    readonly functions: FunctionLinks;

    /** [lld] Skip prototype methods when binding cross-module links. Calls use the property allocated by Classes for the closed receiver type. */
    constructor(
        program: Program,
        request: JavaScriptRequest,
        layout: Layout,
        modules: owned<OutputModules>,
        functions: owned<FunctionLinks>,
    ) {
        design();
    }

    /** [lld] Export each selected private specialization by the same number used at every referring call. */
    variant(number: uint32): string {
        design();
    }

    launcher(id: InstanceId): ImportLink {
        design();
    }

    published(id: InstanceId): boolean {
        design();
    }

    /** [lld] Resolve a private host reference including any Forward specialization by its selected number. */
    host(from: ModuleId, number: uint32): ImportLink | null {
        design();
    }

    constant(from: ModuleId, id: ModuleConstantId): ImportLink | null {
        design();
    }

    exports(file: uint32): borrow<List<ExportLink>, this> {
        design();
    }
}
