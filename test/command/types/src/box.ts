export declare class Box<T> {
    private items: T[];
    constructor();
    push(this: mut<Box<T>>, item: owned<T>): void;
    read(): borrow<T, this>;
    echo<U>(x: owned<U>): origins<U, x>;
}

export declare class Key implements ImplicitlyCopyable {
    constructor(id: int32);
}
