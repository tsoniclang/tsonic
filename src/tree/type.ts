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
    shared: boolean;
    mutex: boolean;
    nestedBlock: boolean;
    nestedTable: boolean;
    nestedTask: boolean;
    nestedSequence: boolean;
    nestedBinding: boolean;
    policy: uint32 | null;
    retainedElement: boolean;
    textElement: boolean;
    ownsElements(): boolean { return this.retainedElement; }
    // PlainItems, ScalarKey and TextKey have no end. A collection
    // can require an addressable home without a release at scope exit.
    plainCollection(): boolean {
        return (this.block || this.table) && !this.retainedElement && this.policy === null;
    }
    smallElement: boolean;
    handle: string;
    cross: boolean;
    atomic: string;
    table: boolean;
    textKey: boolean;
    retained: boolean;
    moveOnly: boolean;
    copyMethod(): boolean { return this.borrowed || this.address || (!this.moveOnly && !this.indirect && !this.block && !this.table && this.keyword !== "global::Tsonic.Runtime.Binding" && this.handle !== "Guard"); }
    storage(): boolean { if (this.address || this.borrowed || !this.listForm.isEmpty) return false; return this.table || this.retained || this.indirect || this.block; }
    indirect: boolean;
    separate: boolean;
    address: boolean;
    wideInteger(): boolean { return this.keyword === "global::System.Int128" || this.keyword === "global::System.UInt128"; }
    small(): boolean { return this.keyword === "global::Tsonic.Runtime.BFloat" || this.keyword === "global::System.Half"; }
    // Carry the dependencies of the entire argument even when the only
    // occurrence is in a field of another closed type.
    include(this: mut<Type>, part: Type): void {
        this.shared = this.shared || part.shared || (part.handle !== "" && part.handle !== "Atomic");
        this.mutex = this.mutex || part.mutex || part.handle === "Mutex" || part.handle === "Guard";
        this.nestedBlock = this.nestedBlock || part.nestedBlock || part.block || part.view;
        this.nestedTable = this.nestedTable || part.nestedTable || part.table;
        this.nestedTask = this.nestedTask || part.nestedTask || part.runner !== "";
        this.nestedSequence = this.nestedSequence || part.nestedSequence || part.item !== "";
        this.nestedBinding = this.nestedBinding || part.nestedBinding || part.keyword === "global::Tsonic.Runtime.Binding";
        this.textKey = this.textKey || part.textKey;
        this.textElement = this.textElement || part.textElement || part.keyword === "global::Tsonic.Runtime.Text";
        this.smallElement = this.smallElement || part.smallElement || part.small();
    }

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
        this.shared = false;
        this.mutex = false;
        this.nestedBlock = false;
        this.nestedTable = false;
        this.nestedTask = false;
        this.nestedSequence = false;
        this.nestedBinding = false;
        this.retainedElement = false;
        this.smallElement = false;
        this.indirect = false;
        this.separate = false;
        this.address = false;
    }
}
