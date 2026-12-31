import { design } from "../../design.js";

export const assemblyInstance = "net11.0";

export const invalidIdentifierUnit: uint32 = 0;
export const identifierStart: uint32 = 1;

/** [lld] Keep the identifier after CLR encoding and use a verbatim identifier for C# reserved words and contextual words forbidden as type names. Apply the same spelling to declarations and references. */
export function className(module: string): string {
    design();
}

export function identifierKind(code: uint32): uint32 {
    design();
}

export function identifier(name: string): boolean {
    design();
}

export function qualified(name: string): string | null {
    design();
}

/** [lld] The CLR name of each linked class by its external id, and the evidence that a stated owner has an end. value tells a struct from a class. */
export class Declarations {
    private names: Map<string, string>;
    private values: Set<string>;
    constructor() {
        design();
    }
    get(key: string): string | null {
        design();
    }
    containsKey(key: string): boolean {
        design();
    }
    set(this: mut<Declarations>, key: string, name: string): void {
        design();
    }
    /** [lld] The reader found System.IDisposable on the type or on one of its base classes. */
    markDisposable(this: mut<Declarations>, key: string, value: boolean): void {
        design();
    }
    disposable(key: string): boolean {
        design();
    }
    value(key: string): boolean {
        design();
    }
}

/** [lld] Encode a value or member name. Escape reserved tokens in every position. Respect ordinary uses of contextual words such as file and required. */
export function valueName(module: string): string {
    design();
}

/** [lld] Apply the shared word split for a type, namespace, file, function, constant or property before CLR legality and collision reservation. */
export function title(name: string, style: boolean): string {
    design();
}
/** [lld] Apply lower camel case to source locals and parameters. */
export function localSpelling(name: string, style: boolean): string {
    design();
}
/** [lld] Use a leading underscore and lower camel case for internal fields. */
export function fieldSpelling(name: string, style: boolean): string {
    design();
}
