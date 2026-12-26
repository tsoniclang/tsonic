import type { Attribute } from "./attribute.js";
import type { Type } from "./type.js";

export class Struct {
    readonly type: Type;
    attributes: Attribute[];
    properties: Set<uint32>;
    fieldsOnly: Set<uint32>;
    fields: Type[];
    tags: uint32[];

    constructor(type: Type) {
        this.type = type;
        this.attributes = [];
        this.fieldsOnly = new Set<uint32>();
        this.properties = new Set<uint32>();
        this.fields = [];
        this.tags = [];
    }
}
