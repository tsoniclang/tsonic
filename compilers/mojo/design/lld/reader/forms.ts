import { design } from "../design.js";
import { DocParameter } from "./document";
import { TypeText } from "./signatures";

export class Form {
    readonly text: string;
    readonly conversion: string;

    constructor(text: string, conversion: string) {
        design();
    }
}

export class Omission {
    readonly reason: string;
    readonly apart: boolean;

    constructor(reason: string, apart: boolean) {
        design();
    }
}

export const wholeNumbers: string[] = [
    "Int8",
    "Int16",
    "Int32",
    "Int64",
    "Int128",
    "UInt8",
    "UInt16",
    "UInt32",
    "UInt64",
    "UInt128",
];
export const floats: string[] = ["Float16", "BFloat16", "Float32", "Float64"];

export function acceptsSpan(type: TypeText, parameters: DocParameter[], mutable: boolean): boolean {
    design();
}

export function inputForm(type: TypeText, convention: string, parameters: DocParameter[]): Form | Omission {
    design();
}

export function resultForm(type: TypeText): Form | Omission {
    design();
}
