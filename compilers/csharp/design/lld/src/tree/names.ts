import { design } from "../../design.js";

// A file imports a namespace for types and a static class for free members.
// Bind the simple member spelling only when the declaring file is unique.
export class Imports {
    usingNames: Set<string>;
    usingClasses: Set<string>;
    bindings: Map<string, string>;
    products: Map<string, string>;
    /** [lld] A shortened declaration name is independent of an import alias. Resolve either at an identifier boundary, including inside a constructed type. */
    declared: Map<string, string>;
    aliases: Map<string, string>;
    visible: Set<string>;
    /** [lld] Record runtime type heads used in the module including nested arguments. */
    referencedSupport: Set<string>;
    /** [lld] Reserve a namespace alias only for a collision with a needed runtime type. */
    runtimeAlias: string;
    /** [lld] Resolve an imported type that would otherwise shadow the runtime Text, without taking any name from source. */
    textAlias: boolean;
    roots: Set<string>;
    constructor() {
        design();
    }
    bind(this: mut<Imports>, name: string, owner: string): void {
        design();
    }
    /** [lld] Import products in the program namespace and disambiguate names shared with file hosts. */
    directives(): string {
        design();
    }
    /** [lld] Select file-local names only in type operands, preserving surrounding generic and byref syntax. */
    spelling(type: string): string {
        design();
    }
    /** [lld] Place the runtime outside the namespace and sort program imports and any selected runtime aliases inside it. Qualify a root hidden by any enclosing program or runtime namespace at the directive. */
    header(space: string, runtime: boolean): string {
        design();
    }
}
