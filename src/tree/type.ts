import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    runner: string;
    item: string;
    itemPolicy: string;
    stackOnly: boolean;
    scalar: boolean;
    union: boolean;
    listForm: string;
    block: boolean;
    inlineStorage: string;
    emptyArray: boolean;
    view: boolean;
    writableView: boolean;
    viewItem: string;
    borrowed: boolean;
    elementHandle: string;
    policy: uint32 | null;
    retainedElement: boolean;
    textElement: boolean;
    ownsElements(): boolean { return this.retainedElement; }
    smallElement: boolean;
    handle: string;
    cross: boolean;
    atomic: string;
    table: boolean;
    textKey: boolean;
    retained: boolean;
    moveOnly: boolean;
    copyMethod(): boolean { return this.borrowed || this.address || (!this.moveOnly && !this.indirect && !this.block && !this.table && this.keyword !== "Binding" && this.handle !== "Guard"); }
    storage(): boolean { if (this.address || this.borrowed || !this.listForm.isEmpty) return false; return this.table || this.retained || this.indirect || this.block; }
    indirect: boolean;
    separate: boolean;
    address: boolean;
    small(): boolean { return this.keyword === "BFloat" || this.keyword === "global::System.Half"; }
    constructor(keyword: string) {
        this.keyword = keyword;
        this.runner = "";
        this.item = "";
        this.itemPolicy = "";
        this.policy = null;
        this.handle = "";
        this.cross = false;
        this.atomic = "";
        this.table = false;
        this.textKey = false;
        this.retained = false;
        this.moveOnly = false;
        this.stackOnly = false;
        this.scalar = false;
        this.union = false;
        this.listForm = "";
        this.block = false;
        this.inlineStorage = "";
        this.emptyArray = false;
        this.view = false;
        this.writableView = false;
        this.viewItem = "";
        this.borrowed = false;
        this.textElement = false;
        this.elementHandle = "";
        this.retainedElement = false;
        this.smallElement = false;
        this.indirect = false;
        this.separate = false;
        this.address = false;
    }
}
