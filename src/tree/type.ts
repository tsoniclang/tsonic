import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    indirect: boolean;
    constructor(keyword: string) {
        this.keyword = keyword;
        this.indirect = false;
    }
}
