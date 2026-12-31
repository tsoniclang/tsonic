import { design } from "../../design.js";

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
