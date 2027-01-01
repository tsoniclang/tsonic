import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    storageSuffix: string;
    nullable(): boolean {
        return this.keyword.endsWith("?");
    }
    nullableReference: boolean;
    operation(name: string): string {
        return "." + name + this.storageSuffix + "()";
    }
    parameter: string;
    origin: uint32 | null;
    application: uint32 | null;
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
    nestedBlock: boolean;
    nestedTask: boolean;
    nestedSequence: boolean;
    nestedBinding: boolean;
    policy: uint32 | null;
    retainedElement: boolean;
    ownsElements(): boolean {
        return this.retainedElement;
    }
    // PlainItems has no end. A collection
    // can require an addressable home without a release at scope exit.
    plainCollection(): boolean {
        return this.block && !this.retainedElement && this.policy === null;
    }
    smallElement: boolean;
    retained: boolean;
    moveOnly: boolean;
    // A CLR readonly receiver would copy a nested Word or Interior.
    interior: boolean;
    copyMethod(): boolean {
        return (
            this.borrowed ||
            this.address ||
            (!this.moveOnly && !this.indirect && !this.block && this.keyword !== "global::Tsonic.Runtime.Binding")
        );
    }
    storage(): boolean {
        if (this.address || this.borrowed || !this.listForm.isEmpty()) {
            return false;
        }
        return this.retained || this.indirect || this.block;
    }
    // A struct with an end stays inline. A class with an end stands behind Foreign.
    foreignValue: boolean;
    foreign(): boolean {
        return this.foreignValue || this.keyword === "global::Tsonic.Runtime.Foreign";
    }
    indirect: boolean;
    separate: boolean;
    cell: boolean;
    address: boolean;
    refReturn: string;
    wideInteger(): boolean {
        return this.keyword === "global::System.Int128" || this.keyword === "global::System.UInt128";
    }
    small(): boolean {
        return this.keyword === "global::Tsonic.Runtime.BFloat" || this.keyword === "global::System.Half";
    }
    // Carry the dependencies of the entire argument even when the only
    // occurrence is in a field of another closed type.
    include(this: mut<Type>, part: Type): void {
        this.nestedBlock = this.nestedBlock || part.nestedBlock || part.block || part.view;
        this.nestedTask = this.nestedTask || part.nestedTask || part.runner !== "";
        this.nestedSequence = this.nestedSequence || part.nestedSequence || part.item !== "";
        this.nestedBinding =
            this.nestedBinding || part.nestedBinding || part.keyword === "global::Tsonic.Runtime.Binding";
        this.smallElement = this.smallElement || part.smallElement || part.small();
    }

    constructor(keyword: string) {
        this.keyword = keyword;
        this.storageSuffix = "";
        this.nullableReference = false;
        this.parameter = "";
        this.origin = null;
        this.application = null;
        this.runner = "";
        this.item = "";
        this.itemPolicy = "";
        this.policy = null;
        this.retained = false;
        this.moveOnly = false;
        this.interior = false;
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
        this.nestedBlock = false;
        this.nestedTask = false;
        this.nestedSequence = false;
        this.nestedBinding = false;
        this.retainedElement = false;
        this.smallElement = false;
        this.foreignValue = false;
        this.indirect = false;
        this.separate = false;
        this.cell = false;
        this.address = false;
        this.refReturn = "";
    }
}
