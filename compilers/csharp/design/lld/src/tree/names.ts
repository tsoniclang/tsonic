import { design } from "../../design.js";

/** [lld] Take the names of the runtime types, which generated code writes without a namespace, before the classes of the program get theirs, so that user types such as Fault and Ref receive distinct names even when their runtime files are selected later. The architecture test compares the names with the declarations in the runtime folder. */
export function reserveRuntime(taken: mut<Set<string>>): void {
    design();
}

// A file imports a namespace for types and a static class for free members.
// Bind the simple member spelling only when the declaring file is unique.
export class Imports {
    usingNames: Set<string>;
    usingClasses: Set<string>;
    bindings: Map<string, string>;
    constructor() {
        design();
    }
    bind(this: mut<Imports>, name: string, owner: string): void {
        design();
    }
    directives(): string {
        design();
    }
    header(space: string, runtime: boolean): string {
        design();
    }
}
