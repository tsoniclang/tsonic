import { design } from "../design.js";
import { Nulls } from "./packages/attributes";
import { Type } from "./packages/signatures";
import { Spellings } from "./packages/identity";

export function scalar(name: string): string {
    design();
}

export function tupleFields(): string[] {
    design();
}

export class Form {
    text: string;
    conversion: string;
    reference: boolean;
    constructor(text: string, conversion: string, reference: boolean) {
        design();
    }
}

export function project(type: Type, output: boolean, nullable: uint32, names: Spellings): Form {
    design();
}

export function annotated(type: Type, output: boolean, flags: mut<Nulls>, returned: boolean, names: Spellings): Form {
    design();
}

export function taskProjection(name: string): boolean {
    design();
}
