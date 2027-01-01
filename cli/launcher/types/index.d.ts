// Editor declarations only. Tsonic verifies ownership, effects and numeric widths.
interface Object {}
interface Function {
    readonly name: string;
}
interface CallableFunction extends Function {}
interface NewableFunction extends Function {}
interface IArguments {
    readonly [index: number]: unknown;
}
interface Boolean {}
interface Number {}
interface Symbol {}
declare const Symbol: {
    readonly iterator: unique symbol;
    readonly asyncIterator: unique symbol;
    readonly dispose: unique symbol;
    readonly asyncDispose: unique symbol;
};
interface ClassDecoratorContext<C = unknown> {
    readonly kind: "class";
}
interface ClassMethodDecoratorContext<T = unknown, V = unknown> {
    readonly kind: "method";
}
interface Disposable {
    [Symbol.dispose](): void;
}
interface AsyncDisposable {
    [Symbol.asyncDispose](): Promise<void>;
}
interface Iterator<T, R = void, N = unknown> {
    next(...args: [] | [N]): { done?: false; value: T } | { done: true; value: R };
}
interface Iterable<T, R = void, N = unknown> {
    [Symbol.iterator](): Iterator<T, R, N>;
}
interface IterableIterator<T, R = void, N = unknown> extends Iterator<T, R, N>, Iterable<T, R, N> {}
interface Generator<T, R = void, N = unknown> extends Iterator<T, R, N> {
    [Symbol.iterator](): Generator<T, R, N>;
}
interface AsyncIterator<T, R = void, N = unknown> {
    next(...args: [] | [N]): Promise<{ done?: false; value: T } | { done: true; value: R }>;
}
interface AsyncIterable<T, R = void, N = unknown> {
    [Symbol.asyncIterator](): AsyncIterator<T, R, N>;
}
interface AsyncIterableIterator<T, R = void, N = unknown> extends AsyncIterator<T, R, N>, AsyncIterable<T, R, N> {}
interface AsyncGenerator<T, R = void, N = unknown> extends AsyncIterator<T, R, N> {
    [Symbol.asyncIterator](): AsyncGenerator<T, R, N>;
}
interface PromiseLike<T> {
    then<R = T, E = never>(
        ok?: (value: T) => R | PromiseLike<R>,
        fail?: (error: Error) => E | PromiseLike<E>,
    ): PromiseLike<R | E>;
}
type Awaited<T> = T extends null | undefined ? T : T extends PromiseLike<infer Value> ? Awaited<Value> : T;
interface Promise<T> extends PromiseLike<T> {}
declare const Promise: {
    new <T>(executor: (resolve: (value: T) => void, reject: (error: Error) => void) => void): Promise<T>;
};
type Task<T> = Promise<T>;
type Sequence<T> = Generator<T>;
type AsyncSequence<T> = AsyncGenerator<T>;
declare class Error {
    constructor(message: string);
    readonly message: string;
}
interface Unknown {
    asString(): string | null;
    asBoolean(): boolean | null;
    asNumber<N extends number>(): N | null;
    isAbsent(): boolean;
}
declare const Unknown: {
    from(value: string | boolean | number | null | Shareable): Unknown;
};
type mut<T, Source = unknown> = T;
type borrow<T, Source = unknown> = T;
type owned<T> = T;
type origins<T, Sources = unknown> = T;
interface Movable {}
interface Copyable extends Movable {}
interface ImplicitlyCopyable extends Copyable {}
interface Sendable {}
interface Shareable {}
interface Plain {}
type comptime<T> = T;
type ast<F> = F;
type typefn<N, Inputs = unknown, Output = unknown> = unknown;
declare function move<T>(value: T): T;
declare function copy<T>(value: T): T;
declare function replace<T>(place: T, value: T): T;
declare function checked<T>(value: T): T;
declare function comptime<T>(value: T): T;
declare function unsafe<T>(body: () => T): T;
declare function is<T>(value: unknown): value is T;
declare function has<T>(value: unknown): value is T;
declare function code<T>(source: string): T;
declare function reference(value: Function, context: unknown): void;
declare function drop(value: Function, context: unknown): void;
declare function finish(value: Function, context: unknown): void;
declare namespace operators {
    const iterate: unique symbol;
    const next: unique symbol;
    function add<T>(a: T, b: T): T;
    function subtract<T>(a: T, b: T): T;
    function multiply<T>(a: T, b: T): T;
    function divide<T>(a: T, b: T): T;
    function remainder<T>(a: T, b: T): T;
}
interface NumericConversion {
    (value: number): number;
    parse(text: string): number | null;
}
type int8 = number;
declare const int8: NumericConversion;
type uint8 = number;
declare const uint8: NumericConversion;
type int16 = number;
declare const int16: NumericConversion;
type uint16 = number;
declare const uint16: NumericConversion;
type int32 = number;
declare const int32: NumericConversion;
type uint32 = number;
declare const uint32: NumericConversion;
type int64 = number;
declare const int64: NumericConversion;
type uint64 = number;
declare const uint64: NumericConversion;
type float16 = number;
declare const float16: NumericConversion;
type bfloat16 = number;
declare const bfloat16: NumericConversion;
type float32 = number;
declare const float32: NumericConversion;
type float64 = number;
declare const float64: NumericConversion;

interface ReadonlyArray<T> extends Iterable<T> {
    readonly [index: number]: T;
    readonly count: uint32;
    readonly isEmpty: boolean;
    slice(start: uint32, end?: uint32): Slice<T>;
    split(at: uint32): [Slice<T>, Slice<T>];
    join(separator: string): string;
}
interface Slice<T> extends ReadonlyArray<T> {
    [index: number]: T;
    exchange(first: uint32, second: uint32): void;
}
interface Array<T> extends Slice<T> {
    add(value: T): void;
    reserve(capacity: uint32): void;
    resize(count: uint32, value: T): void;
    insert(index: uint32, value: T): void;
    remove(index: uint32): T;
    pop(): T | null;
    clear(): void;
}
type Index<N extends number = number> = uint32;
declare const Index: { from<N extends number>(position: uint32): Index<N> | null };
type Map<K, V> = { [key in K & (string | number)]: V } & {
    readonly count: uint32;
    readonly isEmpty: boolean;
    get(key: K): V | null;
    has(key: K): boolean;
    set(key: K, value: V): void;
    replace(key: K, value: V): V | null;
    remove(key: K): V | null;
    clear(): void;
    reserve(count: uint32): void;
    [Symbol.iterator](): Iterator<{ key: K; value: V }>;
};
declare const Map: { new <K, V>(): Map<K, V> };
declare class Set<K> implements Iterable<K> {
    readonly count: uint32;
    readonly isEmpty: boolean;
    has(value: K): boolean;
    add(value: K): boolean;
    remove(value: K): boolean;
    clear(): void;
    reserve(count: uint32): void;
    [Symbol.iterator](): Iterator<K>;
}
interface Position {
    compare(other: Position): int32;
}
interface String extends Iterable<uint32> {
    readonly byteCount: uint32;
    readonly characterCount: uint32;
    code(at: Position): uint32 | null;
    after(at: Position, part: string): Position | null;
    next(at: Position): Position | null;
    previous(at: Position): Position | null;
    readonly isEmpty: boolean;
    start(): Position;
    end(): Position;
    compare(text: string): int32;
    contains(text: string): boolean;
    startsWith(text: string): boolean;
    endsWith(text: string): boolean;
    split(text: string | RegExp): string[];
    replace(pattern: RegExp, replacement: string | ((match: Match) => string)): string;
    replaceAll(pattern: string | RegExp, replacement: string | ((match: Match) => string)): string;
    trim(): string;
    upper(): string;
    lower(): string;
    toBytes(): uint8[];
    slice(start: Position, end?: Position): string;
    find(text: string, from?: Position): Position | null;
    findLast(text: string): Position | null;
    offset16(position: Position): uint32;
    at16(offset: uint32): Position | null;
}
declare const string: {
    fromCode(code: uint32): string | null;
    fromBytes(bytes: Slice<uint8>): string | null;
};
interface Match {
    readonly text: string;
    readonly start: Position;
    readonly end: Position;
    groupStart(key: string | uint32): Position | null;
    groupEnd(key: string | uint32): Position | null;
    group(key: string | uint32): string | null;
}
declare class RegExp {
    constructor(pattern: string, flags?: string);
    test(text: string): boolean;
    find(text: string, from?: Position): Match | null;
    findAll(text: string): Sequence<Match>;
}
declare class Shared<T> {
    constructor(value: T);
    readonly value: T;
    weak(): Weak<T>;
}
interface Weak<T> {
    upgrade(): Shared<T> | null;
}
declare class Mutex<T> {
    constructor(value: T);
    lock(): Disposable & { value: T };
}
declare class Atomic<T> {
    constructor(value: T);
    load(): T;
    store(value: T): void;
    compareExchange(expected: T, desired: T): T;
}
declare function ast<T>(): TypeAst;
declare function ast(reference: TypeReference): TypeAst;
declare class TypeReference implements ImplicitlyCopyable {
    private readonly type: uint32;
    private constructor(type: uint32);
    same(other: TypeReference): boolean;
}
type TypeAst = BasicType | ListType | ArrayType | MapType | UnionType | RecordType | ClassType | LaterType;
declare class BasicType {
    readonly name: string;
    private constructor(name: string);
}
declare class ListType {
    readonly element: TypeReference;
    private constructor(element: TypeReference);
}
declare class ArrayType {
    readonly element: TypeReference;
    readonly length: uint32;
    private constructor(element: TypeReference, length: uint32);
}
declare class MapType {
    readonly key: TypeReference;
    readonly value: TypeReference;
    private constructor(key: TypeReference, value: TypeReference);
}
declare class UnionType {
    readonly members: TypeReference[];
    readonly absent: boolean;
    private constructor(members: owned<TypeReference[]>, absent: boolean);
}
declare class RecordType {
    readonly fields: FieldAst[];
    private constructor(fields: owned<FieldAst[]>);
}
declare class ClassType {
    readonly fields: FieldAst[];
    readonly construction: ConstructorAst | null;
    readonly hidden: boolean;
    readonly drop: boolean;
    readonly finish: boolean;
    private constructor();
}
declare class LaterType {
    private constructor();
}
declare class FieldAst {
    readonly name: string;
    readonly type: TypeReference;
    private constructor(name: string, type: TypeReference);
}
declare class ConstructorAst {
    readonly inputs: InputAst[];
    readonly missing: FieldAst[];
    private constructor(inputs: owned<InputAst[]>, missing: owned<FieldAst[]>);
}
declare class InputAst {
    readonly name: string;
    readonly type: TypeReference;
    readonly owned: boolean;
    readonly rest: boolean;
    private constructor(name: string, type: TypeReference, owned: boolean, rest: boolean);
}
declare class FunctionAst {
    readonly inputs: TypeReference[];
    readonly result: ExpressionAst;
    private constructor(inputs: owned<TypeReference[]>, result: owned<ExpressionAst>);
}
type ExpressionAst = InputRead | FieldRead | WrittenValue | OperationAst | LaterExpression;
declare class InputRead {
    readonly position: uint32;
    readonly type: TypeReference;
    private constructor(position: uint32, type: TypeReference);
}
declare class FieldRead {
    readonly object: ExpressionAst;
    readonly name: string;
    readonly type: TypeReference;
    private constructor(object: owned<ExpressionAst>, name: string, type: TypeReference);
}
declare class WrittenValue {
    readonly text: string;
    readonly type: TypeReference;
    private constructor(text: string, type: TypeReference);
}
declare class OperationAst {
    readonly name: string;
    readonly inputs: ExpressionAst[];
    readonly type: TypeReference;
    private constructor(name: string, inputs: owned<ExpressionAst[]>, type: TypeReference);
}
declare class LaterExpression {
    private constructor();
}

interface Attribute {
    readonly __attribute: unique symbol;
}
declare const inline: Attribute;
declare function align(bytes: uint32): Attribute;
declare function cname(symbol: string): Attribute;
declare function deprecated(message: string): Attribute;
declare function attr(
    first: Attribute | { readonly [key: string]: Attribute | readonly Attribute[] },
    ...rest: (Attribute | { readonly [key: string]: Attribute | readonly Attribute[] })[]
): void;
