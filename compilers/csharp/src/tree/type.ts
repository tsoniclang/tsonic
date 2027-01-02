import type { ImplicitlyCopyable } from "@platform/core";

export class Type implements ImplicitlyCopyable {
    readonly keyword: string;
    // A loan of a union with the place of its value, UnionLoan.
    unionLoan: boolean;
    // A function or interface value, and a value of that type or null. A function is an object of its own class,
    // Function<T, U>, and an interface value a Binding.
    binding: boolean;
    callable: boolean;
    optionalBinding: boolean;
    // The runtime types that hold a place of their own: Block<T>, Interior<T> and the word of an atomic value.
    memoryBlock: boolean;
    cellPlace: boolean;
    atomicWord: boolean;
    storageSuffix: string;
    nullable(): boolean {
        return this.keyword.endsWith("?");
    }
    nullableReference: boolean;
    // The policy of a parameter knows how its values are copied and ended.
    private throughPolicy(): boolean {
        return this.variable || this.optional;
    }
    // default(KItems).Copy(key), or key.Copy(). A struct can hold a function value that one application copies because
    // nothing ends it there. The copy has the same object.
    copyOf(place: string): string {
        if (this.callable && !this.throughPolicy()) {
            return place;
        }
        return this.throughPolicy() ? `default(${this.itemRelease}).Copy(${place})` : place + this.operation("Copy");
    }
    takeOf(place: string): string {
        return this.throughPolicy() || this.callable
            ? `global::Tsonic.Runtime.Transfer.Take(ref ${place})`
            : place + this.operation("Take");
    }
    // The caller is the executor where the end runs in a body that has one.
    endOf(place: string, caller: string): string {
        const passed = this.called ? caller : "";
        if (this.callable) {
            return `global::Tsonic.Runtime.Callable.End(ref ${place}${passed.isEmpty() ? "" : ", " + passed})`;
        }
        const shared = this.indirect && !this.itemRelease.isEmpty();
        if (this.throughPolicy() || shared) {
            const type = shared ? "global::Tsonic.Runtime.Owner" : this.keyword;
            const input = passed.isEmpty() ? "" : ", " + passed;
            return `global::Tsonic.Runtime.Transfer.End<${type}, ${this.itemRelease}>(ref ${place}${input})`;
        }
        // A task keeps the policy of its result from its start. A list gets the one of its elements here.
        if (this.block && !this.elementEnd.isEmpty() && !caller.isEmpty()) {
            return `${place}.End(global::Tsonic.Runtime.Transfer.For<${this.elementEnd}>(${caller}))`;
        }
        return `${place}.End${this.storageSuffix}(${passed})`;
    }
    operation(name: string): string {
        return "." + name + this.storageSuffix + "()";
    }
    // The type of the source, with the parameters of the scope in it.
    term: uint32 | null;
    scope: uint32;
    // The struct that declares it, shared by all its applications.
    product: uint32 | null;
    // The number of the struct whose fields a value of this type has.
    struct(): uint32 {
        const number = this.product;
        if (number === null) {
            throw new Error("Expected a type with a struct of its own");
        }
        return number;
    }
    // Its end can need the executor of the caller.
    called: boolean;
    // For a list: the type and the policy of its elements if their end can need the executor.
    elementEnd: string;
    // The type that an application gives to a parameter. The declaration lends it as a whole: Loan<Maybe<T>>.
    argument: boolean;
    // A parameter of the declaration that is written. Its values are taken, copied and ended through its policy.
    variable: boolean;
    itemRelease: string;
    // A list of fixed length behind a parameter: its policy gives the elements.
    fixedRows: boolean;
    // The policy with the operations of an atomic word of an open type.
    wordPolicy: string;
    // The elements of a fixed list as a span: rows.ReadPart(), or default(TRowsItems).ReadPart(in rows). Empty for another list.
    partBefore(writable: boolean): string {
        return this.fixedRows ? `default(${this.itemRelease}).${writable ? "Part(ref " : "ReadPart(in "}` : "";
    }
    partAfter(writable: boolean): string {
        return this.fixedRows ? ")" : this.inlineStorage.isEmpty() ? "" : writable ? ".Part()" : ".ReadPart()";
    }
    // Maybe<T>.
    optional: boolean;
    // A read loan of `T | null`: a reference to the T that can be absent. The keyword is that of the T.
    lentOptional: boolean;
    // One of the two, and the T has a null or a tag for null of its own.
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
    nestedCallable: boolean;
    // It contains a Maybe<T>.
    nestedMaybe: boolean;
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
        return this.borrowed || this.address || (!this.moveOnly && !this.indirect && !this.block && !this.binding);
    }
    storage(): boolean {
        if (this.address || this.borrowed || !this.listForm.isEmpty()) {
            return false;
        }
        return this.retained || this.indirect || this.block;
    }
    // A struct with an end stays inline. A class with an end stands behind Foreign.
    foreignValue: boolean;
    foreignObject: boolean;
    foreign(): boolean {
        return this.foreignValue || this.foreignObject;
    }
    // The type of a caught failure, ErrorValue.
    failure: boolean;
    indirect: boolean;
    separate: boolean;
    cell: boolean;
    address: boolean;
    refReturn: string;
    // The end of the value at a place, and the value taken out of it, where no executor is needed.
    ended(place: string): string {
        return this.callable ? `global::Tsonic.Runtime.Callable.End(ref ${place})` : place + this.operation("End");
    }
    taken(place: string): string {
        return this.callable ? `global::Tsonic.Runtime.Transfer.Take(ref ${place})` : place + this.operation("Take");
    }
    wideInteger(): boolean {
        return this.keyword === "global::System.Int128" || this.keyword === "global::System.UInt128";
    }
    small(): boolean {
        return this.brain() || this.keyword === "global::System.Half";
    }
    // The number type that .NET lacks.
    brain(): boolean {
        return this.keyword === "global::Tsonic.Runtime.BFloat";
    }
    // Carry the dependencies of the entire argument even when the only
    // occurrence is in a field of another closed type.
    include(this: mut<Type>, part: Type): void {
        this.nestedBlock = this.nestedBlock || part.nestedBlock || part.block || part.view;
        this.nestedTask = this.nestedTask || part.nestedTask || part.runner !== "";
        this.nestedSequence = this.nestedSequence || part.nestedSequence || part.item !== "";
        this.nestedBinding = this.nestedBinding || part.nestedBinding || (part.binding && !part.callable);
        this.nestedCallable = this.nestedCallable || part.nestedCallable || part.callable;
        this.nestedMaybe = this.nestedMaybe || part.nestedMaybe || part.optional || part.lentOptional;
        this.smallElement = this.smallElement || part.smallElement || part.small();
    }

    // The same type under another name.
    named(keyword: string): Type {
        let result = new Type(keyword);
        result.called = this.called;
        result.storageSuffix = this.storageSuffix;
        result.retained = this.retained;
        result.moveOnly = this.moveOnly;
        result.interior = this.interior;
        result.union = this.union;
        result.indirect = this.indirect;
        result.separate = this.separate;
        result.product = this.product;
        result.include(this);
        return result;
    }

    constructor(keyword: string) {
        this.keyword = keyword;
        this.unionLoan = false;
        this.binding = false;
        this.callable = false;
        this.optionalBinding = false;
        this.memoryBlock = false;
        this.cellPlace = false;
        this.atomicWord = false;
        this.called = false;
        this.elementEnd = "";
        this.storageSuffix = "";
        this.nullableReference = false;
        this.term = null;
        this.scope = 0;
        this.product = null;
        this.variable = false;
        this.itemRelease = "";
        this.fixedRows = false;
        this.wordPolicy = "";
        this.argument = false;
        this.optional = false;
        this.lentOptional = false;
        this.nestedOptional = false;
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
        this.nestedCallable = false;
        this.retainedElement = false;
        this.smallElement = false;
        this.foreignValue = false;
        this.foreignObject = false;
        this.failure = false;
        this.nestedMaybe = false;
        this.indirect = false;
        this.separate = false;
        this.cell = false;
        this.address = false;
        this.refReturn = "";
    }

    // What reads the place of a stored loan. A loan of `T | null` has no place if the value is absent.
    content(): string {
        return this.lentOptional ? ".OrAbsent()" : ".Value";
    }
}

export function unionLoanType(): Type {
    let type = new Type("global::Tsonic.Runtime.UnionLoan");
    type.unionLoan = true;
    return type;
}

export function bindingType(): Type {
    let type = new Type("global::Tsonic.Runtime.Binding");
    type.binding = true;
    return type;
}
