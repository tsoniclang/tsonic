import { design } from "../../design.js";

export const assemblyInstance = "net11.0";

export const invalidIdentifierUnit: uint32 = 0;
export const identifierStart: uint32 = 1;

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

/** [lld] The CLR name of each linked class by its external id, and the evidence that it is an owner. value tells a struct owner from a class owner. */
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
    /** [lld] The reader found Tsonic.Native.Owner among the interfaces of the type. */
    markOwner(this: mut<Declarations>, key: string, value: boolean): void {
        design();
    }
    owner(key: string): boolean {
        design();
    }
    value(key: string): boolean {
        design();
    }
}
