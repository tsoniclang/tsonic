import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    indirect: boolean;
    address: boolean;
    small(): boolean { return this.keyword === "BFloat" || this.keyword === "global::System.Half"; }
    constructor(keyword: string) {
        this.keyword = keyword;
        this.indirect = false;
        this.address = false;
    }
}
