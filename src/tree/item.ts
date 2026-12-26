import type { Type } from "./type.js";

export class Struct {
    readonly type: Type;
    fields: Type[];
    tags: uint32[];

    constructor(type: Type) {
        this.type = type;
        this.fields = [];
        this.tags = [];
    }
}
