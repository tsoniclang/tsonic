import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    constructor(keyword: string) { this.keyword = keyword; }
}
