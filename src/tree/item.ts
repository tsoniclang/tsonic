import type { Attribute } from "./attribute.js";
import type { Type } from "./type.js";

export class Struct {
    readonly type: Type;
    attributes: Attribute[];
    properties: Set<uint32>;
    stack: boolean;
    alignment: uint32;
    fieldsOnly: Set<uint32>;
    id: uint32;
    names: string[];
    fields: Type[];
    tags: uint32[];

    constructor(type: Type) {
        this.type = type;
        this.stack = false;
        this.alignment = 1;
        this.attributes = [];
        this.fieldsOnly = new Set<uint32>();
        this.properties = new Set<uint32>();
        this.id = 0;
        this.names = [];
        this.fields = [];
        this.tags = [];
    }
}

export function distinct(stem: string, taken: mut<Set<string>>): string {
    if (taken.add(stem)) return stem;
    for (let n: uint32 = 2; ; n += 1) {
        const next = `${stem}_${n}`;
        if (taken.add(next)) return next;
    }
}
