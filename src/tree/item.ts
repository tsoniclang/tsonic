import type { Type } from "./type.js";

export class Struct {
    readonly type: Type;
    fields: Type[];

    constructor(type: Type) {
        this.type = type;
        this.fields = [];
    }
}
