// The compiler's private platform declarations. This program has no imports. It can
// be compiled before any of the operations it describes have an implementation.
type Begin = (source: string, revision: string, types: string, reference: boolean, header: string) => void;
type Forward = (types: string, operations: string, errors: string) => void;
type Parameter = (writes: boolean, retained: boolean) => void;
type Inputs = (parameter: Parameter) => void;
type Operation = (declaration: string, inputs: Inputs, mayFail: boolean) => void;

const mayFail: boolean = true;
const infallible: boolean = false;

function none(_parameter: Parameter): void {}
function read(parameter: Parameter): void {
    parameter(false, false);
}
function write(parameter: Parameter): void {
    parameter(true, false);
}
function take(parameter: Parameter): void {
    parameter(false, true);
}
function writeReadRead(parameter: Parameter): void {
    write(parameter);
    read(parameter);
    read(parameter);
}
function readRead(parameter: Parameter): void {
    read(parameter);
    read(parameter);
}
function writeTake(parameter: Parameter): void {
    write(parameter);
    take(parameter);
}
function writeReadTake(parameter: Parameter): void {
    write(parameter);
    read(parameter);
    take(parameter);
}
function writeRead(parameter: Parameter): void {
    write(parameter);
    read(parameter);
}
function readReadRead(parameter: Parameter): void {
    read(parameter);
    read(parameter);
    read(parameter);
}

function choice(begin: Begin, operation: Operation): void {
    begin(
        "platform/choice.ts",
        "platform-choice-4",
        "borrow",
        true,
        "export @reference class Choice<Left, Right> { private constructor() {} }\n",
    );
    operation("export declare function isLeft<Left, Right>(choice: Choice<Left, Right>): boolean;", read, infallible);
    operation(
        "export declare function leftValue<Left, Right>(choice: Choice<Left, Right>): borrow<Left>;",
        read,
        mayFail,
    );
    operation(
        "export declare function rightValue<Left, Right>(choice: Choice<Left, Right>): borrow<Right>;",
        read,
        mayFail,
    );
}

function core(begin: Begin, operation: Operation, forward: Forward): void {
    begin("platform/core.ts", "platform-core-8", "uint32", false, "");
    forward("uint32, int32, float64, borrow, mut, owned, origins, ImplicitlyCopyable", "move, is", "Error");
    operation("export declare function isUint32(value: uint32): boolean;", read, infallible);
    operation("export declare function invalidRange(message: string): never;", read, mayFail);
}

function ieee(begin: Begin, operation: Operation): void {
    begin(
        "platform/ieee.ts",
        "platform-ieee-1",
        "float64, mut",
        true,
        'import type { NumericBits } from "./bits.js";\nexport @reference class FloatCodec { private constructor() {} }\n',
    );
    operation("export declare function createFloatCodec(): FloatCodec;", none, mayFail);
    operation(
        "export declare function packFloat(codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits;",
        writeReadRead,
        false,
    );
    operation(
        "export declare function unpackFloat(codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64;",
        writeReadRead,
        false,
    );
}

function input(begin: Begin, operation: Operation): void {
    begin(
        "platform/input.ts",
        "platform-input-3",
        "uint32, uint64",
        true,
        "export type ByteWidth = uint64;\nexport @reference class InputBytes { private constructor() {} }\n",
    );
    operation("export declare function holdBytes(bytes: InputBytes): InputBytes | null;", read, infallible);
    operation("export declare function requestWidth(count: uint32): ByteWidth;", read, infallible);
    operation("export declare function narrowWidth(width: ByteWidth): uint32 | null;", read, infallible);
    operation("export declare function byteWidth(bytes: InputBytes): ByteWidth;", read, infallible);
}

function list(begin: Begin, operation: Operation): void {
    begin(
        "platform/list.ts",
        "platform-list-4",
        "uint32, borrow, mut, owned, origins",
        true,
        "export @reference class List<Value> { private constructor() {} }\n",
    );
    operation("export declare function createList<Value>(): List<Value>;", none, mayFail);
    operation("export declare function rowCount<Value>(rows: List<Value>): uint32;", read, infallible);
    operation(
        "export declare function rowAt<Value>(rows: List<Value>, position: uint32): borrow<Value, rows>;",
        readRead,
        mayFail,
    );
    operation(
        "export declare function editRow<Value>(rows: mut<List<Value>>, position: uint32): mut<Value, rows>;",
        readRead,
        mayFail,
    );
    operation(
        "export declare function appendRow<Value>(rows: mut<List<Value>>, item: owned<Value>): void;",
        writeTake,
        mayFail,
    );
    operation(
        "export declare function replaceRow<Value>(rows: mut<List<Value>>, position: uint32, item: owned<Value>): void;",
        writeReadTake,
        true,
    );
    operation(
        "export declare function exchangeRow<Value>(rows: mut<List<Value>>, position: uint32, item: owned<Value>): origins<Value, rows>;",
        writeReadTake,
        true,
    );
    operation(
        "export declare function swapRows<Value>(rows: mut<List<Value>>, first: uint32, second: uint32): void;",
        writeReadRead,
        true,
    );
    operation("export declare function popRow<Value>(rows: mut<List<Value>>): Value;", write, mayFail);
}

function names(begin: Begin, operation: Operation): void {
    begin(
        "platform/names.ts",
        "platform-names-1",
        "uint32, mut",
        true,
        "export @reference class Names { private constructor() {} }\n",
    );
    operation("export declare function createNames(): Names;", none, mayFail);
    operation("export declare function nameCount(names: Names): uint32;", read, infallible);
    operation("export declare function findName(names: Names, key: string): uint32 | null;", readRead, infallible);
    operation("export declare function nameAt(names: Names, index: uint32): string;", readRead, mayFail);
    operation("export declare function internName(names: mut<Names>, key: string): uint32 | null;", writeRead, mayFail);
}

function strings(begin: Begin, operation: Operation): void {
    begin("platform/strings.ts", "platform-strings-2", "uint32, int32", false, "");
    operation("export declare function validLabel(text: string): boolean;", read, infallible);
    operation("export declare function unitLength(text: string): uint32;", read, infallible);
    operation("export declare function scalarAt(text: string, offset: uint32): uint32 | null;", readRead, infallible);
    operation(
        "export declare function sliceUnits(text: string, start: uint32, end: uint32): string | null;",
        readReadRead,
        mayFail,
    );
    operation(
        "export declare function startsAt(text: string, start: uint32, expected: string): boolean;",
        readReadRead,
        infallible,
    );
    operation(
        "export declare function findUnits(text: string, part: string, start: uint32): uint32 | null;",
        readReadRead,
        infallible,
    );
    operation("export declare function lastUnits(text: string, part: string): uint32 | null;", readRead, infallible);
}

function unicode(begin: Begin, operation: Operation): void {
    begin(
        "platform/unicode.ts",
        "platform-unicode-3",
        "uint32, mut",
        true,
        "export @reference class TextPieces { private constructor() {} }\n",
    );
    operation("export declare function createText(): TextPieces;", none, mayFail);
    operation("export declare function appendText(output: mut<TextPieces>, part: string): void;", writeRead, mayFail);
    operation(
        "export declare function appendScalar(output: mut<TextPieces>, scalar: uint32): void;",
        writeRead,
        mayFail,
    );
    operation("export declare function finishText(output: TextPieces): string;", read, mayFail);
    operation("export declare function removePart(output: mut<TextPieces>): boolean;", write, infallible);
}

function utf8(begin: Begin, operation: Operation): void {
    begin(
        "platform/utf8.ts",
        "platform-utf8-1",
        "uint32",
        false,
        'import type { Choice } from "./choice.js";\nimport type { InputBytes } from "./input.js";\nimport type { SourceText } from "./text.js";\n',
    );
    operation(
        "export declare function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean>;",
        readRead,
        mayFail,
    );
}

function wide(begin: Begin, operation: Operation): void {
    begin(
        "platform/wide.ts",
        "platform-wide-1",
        "uint32, int32, float64, mut",
        true,
        'import type { NumericBits } from "./bits.js";\nexport @reference class Wide { private constructor() {} }\n',
    );
    operation("export declare function wideWord(word: uint32): Wide;", read, mayFail);
    operation("export declare function wideInteger(bits: NumericBits): Wide;", read, mayFail);
    operation("export declare function truncateWide(value: float64): Wide | null;", read, mayFail);
    operation(
        "export declare function appendDigit(target: mut<Wide>, radix: uint32, digit: uint32): void;",
        writeReadRead,
        mayFail,
    );
    operation("export declare function addWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function subtractWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function multiplyWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function quotientWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function remainderWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function andWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function orWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function xorWide(left: Wide, right: Wide): Wide;", readRead, mayFail);
    operation("export declare function invertWide(value: Wide): Wide;", read, mayFail);
    operation("export declare function negateWide(value: Wide): Wide;", read, mayFail);
    operation("export declare function shiftLeftWide(value: Wide, count: uint32): Wide;", readRead, mayFail);
    operation("export declare function shiftRightWide(value: Wide, count: uint32): Wide;", readRead, mayFail);
    operation("export declare function signedWide(value: Wide, width: uint32): Wide;", readRead, mayFail);
    operation("export declare function unsignedWide(value: Wide, width: uint32): Wide;", readRead, mayFail);
    operation("export declare function compareWide(left: Wide, right: Wide): int32;", readRead, infallible);
    operation("export declare function wideLength(value: Wide): uint32;", read, mayFail);
    operation("export declare function lowWord(value: Wide): uint32;", read, infallible);
    operation("export declare function wideBits(value: Wide): NumericBits;", read, infallible);
}

function words(begin: Begin, operation: Operation): void {
    begin("platform/words.ts", "platform-words-3", "uint32", false, "");
    operation("export declare function hashPair(left: uint32, right: uint32): uint32;", readRead, infallible);
}

export function platform(begin: Begin, operation: Operation, forward: Forward): void {
    choice(begin, operation);
    core(begin, operation, forward);
    ieee(begin, operation);
    input(begin, operation);
    list(begin, operation);
    names(begin, operation);
    strings(begin, operation);
    unicode(begin, operation);
    utf8(begin, operation);
    wide(begin, operation);
    words(begin, operation);
}
