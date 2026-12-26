import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    block: boolean;
    view: boolean;
    smallElement: boolean;
    storage(): boolean { return this.indirect || this.block || this.keyword === "Text"; }
    indirect: boolean;
    address: boolean;
    small(): boolean { return this.keyword === "BFloat" || this.keyword === "global::System.Half"; }
    constructor(keyword: string) {
        this.keyword = keyword;
        this.block = false;
        this.view = false;
        this.smallElement = false;
        this.indirect = false;
        this.address = false;
    }
}
