import { design } from "../design.js";
import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    unionLoan: boolean;
    binding: boolean;
    optionalBinding: boolean;
    memoryBlock: boolean;
    cellPlace: boolean;
    atomicWord: boolean;
    /** [lld] Selected once for every application of the same record declaration. */
    storageSuffix: string;
    /** [lld] True for the CLR nullable representation selected by layout, independent of local aliases. */
    nullable(): boolean {
        design();
    }
    /** [lld] A native nullable reference projects to its non-null reference directly. Nullable value types extract a value. */
    nullableReference: boolean;
    copyOf(place: string): string {
        design();
    }
    takeOf(place: string): string {
        design();
    }
    endOf(place: string, caller: string): string {
        design();
    }
    operation(name: string): string {
        design();
    }
    declared: uint32 | null;
    closed: uint32 | null;
    scope: uint32;
    product: uint32 | null;
    struct(): uint32 {
        design();
    }
    called: boolean;
    elementEnd: string;
    argument: boolean;
    variable: boolean;
    itemRelease: string;
    appliedPolicy: string;
    optional: boolean;
    lentOptional: boolean;
    nestedOptional: boolean;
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
        design();
    }
    plainCollection(): boolean {
        design();
    }
    smallElement: boolean;
    retained: boolean;
    moveOnly: boolean;
    interior: boolean;
    copyMethod(): boolean {
        design();
    }
    storage(): boolean {
        design();
    }
    /** [lld] The platform owner is a struct and stays inline. */
    foreignValue: boolean;
    /** [lld] A platform owner: Foreign for a class, ForeignValue<T> for a struct. */
    foreign(): boolean {
        design();
    }
    indirect: boolean;
    separate: boolean;
    /** [lld] A field with a concrete cell. Its address flag distinguishes a retained loan from an owned payload. */
    cell: boolean;
    address: boolean;
    refReturn: string;
    wideInteger(): boolean {
        design();
    }
    small(): boolean {
        design();
    }
    include(this: mut<Type>, part: Type): void {
        design();
    }

    named(keyword: string): Type {
        design();
    }

    failure: boolean;
    nestedMaybe: boolean;
    foreignObject: boolean;
    constructor(keyword: string) {
        design();
    }

    brain(): boolean {
        design();
    }
}

export function unionLoanType(): Type {
    design();
}

export function bindingType(): Type {
    design();
}
