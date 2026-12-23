// The declaration and its effects are one build input. Offsets count UTF-16 units.
class Library {
    operations = [];

    constructor(header) {
        this.text = header;
    }

    operation(declaration, parameters, failure) {
        this.operations.push({ start: this.text.length, parameters, failure,
            affinity: "Independent", reentrant: false, obligation: null });
        this.text += declaration + "\n";
    }

    input(source, revision) {
        return { source, revision, text: this.text, operations: this.operations };
    }
}

function parameter(normalWrite, retained) {
    return { normalWrite, failureWrite: "None", retained, callback: "Never", condition: "None", obligation: null };
}

const read = parameter("None", false);
const write = parameter("Contents", false);

function coreBinding() {
    const library = new Library('import type { uint32 } from "tsonic/core";\n'
        + 'export type { uint32, int32, float64, borrow, mut, owned, origins, ImplicitlyCopyable } from "tsonic/core";\n'
        + 'export { move, is } from "tsonic/core";\n'
        + 'export { Error } from "tsonic/resources";\n');
    library.operation("export declare function isUint32(value: uint32): boolean;", [read], "Never");
    library.operation("export declare function invalidRange(message: string): never;", [read], "MayFail");
    return library.input("platform/core.ts", "platform-core-8");
}

function inputBinding() {
    const library = new Library('import type { uint32, uint64 } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export type ByteWidth = uint64;\n'
        + 'export @reference class InputBytes { private constructor() {} }\n');
    library.operation("export declare function holdBytes(bytes: InputBytes): InputBytes | null;", [read], "Never");
    library.operation("export declare function requestWidth(count: uint32): ByteWidth;", [read], "Never");
    library.operation("export declare function narrowWidth(width: ByteWidth): uint32 | null;", [read], "Never");
    library.operation("export declare function byteWidth(bytes: InputBytes): ByteWidth;", [read], "Never");
    return library.input("platform/input.ts", "platform-input-3");
}

function utf8Binding() {
    const library = new Library('import type { uint32 } from "tsonic/core";\n'
        + 'import type { Choice } from "./choice.js";\n'
        + 'import type { InputBytes } from "./input.js";\n'
        + 'import type { SourceText } from "./text.js";\n');
    library.operation("export declare function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean>;",
        [read, read], "MayFail");
    return library.input("platform/utf8.ts", "platform-utf8-1");
}

function choiceBinding() {
    const library = new Library('import type { borrow } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class Choice<Left, Right> { private constructor() {} }\n');
    library.operation("export declare function isLeft<Left, Right>(choice: Choice<Left, Right>): boolean;", [read], "Never");
    library.operation("export declare function leftValue<Left, Right>(choice: Choice<Left, Right>): borrow<Left>;", [read], "MayFail");
    library.operation("export declare function rightValue<Left, Right>(choice: Choice<Left, Right>): borrow<Right>;", [read], "MayFail");
    return library.input("platform/choice.ts", "platform-choice-4");
}

function listBinding() {
    const library = new Library('import type { uint32, borrow, mut, owned, origins } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class List<Value> { private constructor() {} }\n');
    const take = parameter("None", true);
    library.operation("export declare function createList<Value>(): List<Value>;", [], "MayFail");
    library.operation("export declare function rowCount<Value>(rows: List<Value>): uint32;", [read], "Never");
    library.operation("export declare function rowAt<Value>(rows: List<Value>, position: uint32): borrow<Value, rows>;",
        [read, read], "MayFail");
    library.operation("export declare function editRow<Value>(rows: mut<List<Value>>, position: uint32): mut<Value, rows>;",
        [read, read], "MayFail");
    library.operation("export declare function appendRow<Value>(rows: mut<List<Value>>, item: owned<Value>): void;",
        [write, take], "MayFail");
    library.operation("export declare function replaceRow<Value>(rows: mut<List<Value>>, position: uint32, item: owned<Value>): void;",
        [write, read, take], "MayFail");
    library.operation("export declare function exchangeRow<Value>(rows: mut<List<Value>>, position: uint32, item: owned<Value>): origins<Value, rows>;",
        [write, read, take], "MayFail");
    library.operation("export declare function swapRows<Value>(rows: mut<List<Value>>, first: uint32, second: uint32): void;",
        [write, read, read], "MayFail");
    library.operation("export declare function popRow<Value>(rows: mut<List<Value>>): Value;", [write], "MayFail");
    return library.input("platform/list.ts", "platform-list-4");
}

function wideBinding() {
    const library = new Library('import type { uint32, int32, float64, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'import type { NumericBits } from "./bits.js";\n'
        + 'export @reference class Wide { private constructor() {} }\n');
    library.operation("export declare function wideWord(word: uint32): Wide;", [read], "MayFail");
    library.operation("export declare function wideInteger(bits: NumericBits): Wide;", [read], "MayFail");
    library.operation("export declare function truncateWide(value: float64): Wide | null;", [read], "MayFail");
    library.operation("export declare function appendDigit(target: mut<Wide>, radix: uint32, digit: uint32): void;",
        [write, read, read], "MayFail");
    library.operation("export declare function addWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function subtractWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function multiplyWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function quotientWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function remainderWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function andWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function orWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function xorWide(left: Wide, right: Wide): Wide;", [read, read], "MayFail");
    library.operation("export declare function invertWide(value: Wide): Wide;", [read], "MayFail");
    library.operation("export declare function negateWide(value: Wide): Wide;", [read], "MayFail");
    library.operation("export declare function shiftLeftWide(value: Wide, count: uint32): Wide;", [read, read], "MayFail");
    library.operation("export declare function shiftRightWide(value: Wide, count: uint32): Wide;", [read, read], "MayFail");
    library.operation("export declare function signedWide(value: Wide, width: uint32): Wide;", [read, read], "MayFail");
    library.operation("export declare function unsignedWide(value: Wide, width: uint32): Wide;", [read, read], "MayFail");
    library.operation("export declare function compareWide(left: Wide, right: Wide): int32;", [read, read], "Never");
    library.operation("export declare function wideLength(value: Wide): uint32;", [read], "MayFail");
    library.operation("export declare function lowWord(value: Wide): uint32;", [read], "Never");
    library.operation("export declare function wideBits(value: Wide): NumericBits;", [read], "Never");
    return library.input("platform/wide.ts", "platform-wide-1");
}

function floatBinding() {
    const library = new Library('import type { float64, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'import type { NumericBits } from "./bits.js";\n'
        + 'export @reference class FloatCodec { private constructor() {} }\n');
    library.operation("export declare function createFloatCodec(): FloatCodec;", [], "MayFail");
    library.operation("export declare function packFloat(codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits;",
        [write, read, read], "Never");
    library.operation("export declare function unpackFloat(codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64;",
        [write, read, read], "Never");
    return library.input("platform/ieee.ts", "platform-ieee-1");
}

function wordBinding() {
    const library = new Library('import type { uint32 } from "tsonic/core";\n');
    library.operation("export declare function hashPair(left: uint32, right: uint32): uint32;", [read, read], "Never");
    return library.input("platform/words.ts", "platform-words-3");
}

function stringBinding() {
    const library = new Library('import type { uint32, int32 } from "tsonic/core";\n');
    library.operation("export declare function validLabel(text: string): boolean;", [read], "Never");
    library.operation("export declare function compareText(left: string, right: string): int32;", [read, read], "Never");
    library.operation("export declare function unitLength(text: string): uint32;", [read], "Never");
    library.operation("export declare function scalarAt(text: string, offset: uint32): uint32 | null;", [read, read], "Never");
    library.operation("export declare function sliceUnits(text: string, start: uint32, end: uint32): string | null;",
        [read, read, read], "MayFail");
    library.operation("export declare function startsAt(text: string, start: uint32, expected: string): boolean;",
        [read, read, read], "Never");
    library.operation("export declare function findUnits(text: string, part: string, start: uint32): uint32 | null;",
        [read, read, read], "Never");
    library.operation("export declare function lastUnits(text: string, part: string): uint32 | null;", [read, read], "Never");
    return library.input("platform/strings.ts", "platform-strings-2");
}

function nameBinding() {
    const library = new Library('import type { uint32, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class Names { private constructor() {} }\n');
    library.operation("export declare function createNames(): Names;", [], "MayFail");
    library.operation("export declare function nameCount(names: Names): uint32;", [read], "Never");
    library.operation("export declare function findName(names: Names, key: string): uint32 | null;", [read, read], "Never");
    library.operation("export declare function nameAt(names: Names, index: uint32): string;", [read, read], "MayFail");
    library.operation("export declare function internName(names: mut<Names>, key: string): uint32 | null;", [write, read], "MayFail");
    return library.input("platform/names.ts", "platform-names-1");
}

function unicodeBinding() {
    const library = new Library('import type { uint32, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class TextPieces { private constructor() {} }\n');
    library.operation("export declare function unicodeStart(scalar: uint32): boolean;", [read], "Never");
    library.operation("export declare function unicodeContinue(scalar: uint32): boolean;", [read], "Never");
    library.operation("export declare function createText(): TextPieces;", [], "MayFail");
    library.operation("export declare function appendText(output: mut<TextPieces>, part: string): void;", [write, read], "MayFail");
    library.operation("export declare function appendScalar(output: mut<TextPieces>, scalar: uint32): void;", [write, read], "MayFail");
    library.operation("export declare function finishText(output: TextPieces): string;", [read], "MayFail");
    library.operation("export declare function removePart(output: mut<TextPieces>): boolean;", [write], "Never");
    return library.input("platform/unicode.ts", "platform-unicode-2");
}

export function declarations() {
    return [
        choiceBinding(), coreBinding(), floatBinding(), inputBinding(), listBinding(), nameBinding(), stringBinding(),
        unicodeBinding(), utf8Binding(), wideBinding(), wordBinding(),
    ];
}
