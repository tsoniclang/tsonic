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
