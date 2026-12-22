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
        + 'export type { uint32, int32, float64, borrow, mut, owned, origins, comptime, ImplicitlyCopyable } from "tsonic/core";\n'
        + 'export { move, is } from "tsonic/core";\n'
        + 'export { Fin, FixedArray } from "tsonic/collections";\n'
        + 'export { Error } from "tsonic/resources";\n');
    library.operation("export declare function isUint32(value: uint32): boolean;", [read], "Never");
    library.operation("export declare function invalidRange(message: string): never;", [read], "MayFail");
    return library.input("platform/core.ts", "platform-core-7");
}

function defaultsBinding() {
    const library = new Library('export { SourceInput, SourceProject } from "../project/input-data.js";\n');
    return library.input("platform/defaults.ts", "platform-defaults-1");
}

function inputBinding() {
    const library = new Library('import type { uint32, uint64, borrow, owned } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export type ByteWidth = uint64;\n'
        + 'export @reference class InputList<Value> { private constructor() {} }\n'
        + 'export class InputWindow<Value> { private readonly items: borrow<InputList<Value>>;\n'
        + '    private constructor(items: InputList<Value>) { this.items = items; } }\n'
        + 'export @reference class InputBytes { private constructor() {} }\n');
    const take = parameter("None", true);
    library.operation("export declare function singleInput<Value>(item: owned<Value>): InputList<Value>;", [take], "MayFail");
    library.operation("export declare function validInputs<Value>(items: InputList<Value>): boolean;", [read], "Never");
    library.operation("export declare function inputCount<Value>(items: InputList<Value>): uint32;", [read], "Never");
    library.operation("export declare function inputAt<Value>(items: InputList<Value>, index: uint32): borrow<Value | null, items>;",
        [read, read], "Never");
    library.operation("export declare function inputWindow<Value>(items: InputList<Value>): InputWindow<Value>;", [read], "MayFail");
    library.operation("export declare function observedAt<Value>(rows: InputWindow<Value>, index: uint32): borrow<Value | null, rows>;",
        [read, read], "MayFail");
    library.operation("export declare function holdBytes(bytes: InputBytes): InputBytes | null;", [read], "Never");
    library.operation("export declare function requestWidth(count: uint32): ByteWidth;", [read], "Never");
    library.operation("export declare function narrowWidth(width: ByteWidth): uint32 | null;", [read], "Never");
    library.operation("export declare function byteWidth(bytes: InputBytes): ByteWidth;", [read], "Never");
    return library.input("platform/input.ts", "platform-input-2");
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

function vocabularyBinding() {
    // This package carries public text only. No operation or tag selection
    // crosses the provider boundary.
    const library = new Library(
        'export type ActualText = string; export type ArgumentAccess = string;\n'
        + 'export type ArithmeticPolicy = string; export type AssignmentToken = string;\n'
        + 'export type BranchOutcome = string; export type CallArgument = string;\n'
        + 'export type CallableAccess = string; export type CallReceiver = string; export type ConstantKind = string;\n'
        + 'export type ContainerForm = string; export type ConversionRule = string;\n'
        + 'export type CoreKind = string; export type DescriptorField = string;\n'
        + 'export type Dimension = string; export type EnvelopeField = string;\n'
        + 'export type EvaluationFault = string; export type ExitKind = string;\n'
        + 'export type Expectation = string; export type ExpectedText = string;\n'
        + 'export type ExternalAffinity = string; export type ExternalCallback = string;\n'
        + 'export type ExternalCondition = string; export type ExternalFailure = string;\n'
        + 'export type ExternalWrite = string; export type FunctionKind = string;\n'
        + 'export type HandlerClause = string; export type IndexMode = string;\n'
        + 'export type InputCode = string; export type InvalidField = string;\n'
        + 'export type InvocationEndpoint = string; export type LiveRole = string;\n'
        + 'export type AnnotationUse = string;\n'
        + 'export type NodeKind = string; export type NumericKind = string;\n'
        + 'export type NumericOperator = string; export type NumericToken = string;\n'
        + 'export type Operation = string; export type OriginShape = string;\n'
        + 'export type OutcomeKind = string; export type PlacePart = string;\n'
        + 'export type Production = string; export type ProtectedForm = string;\n'
        + 'export type ReceiverAccess = string; export type ReferenceCode = string;\n'
        + 'export type RefusalKind = string; export type ReleaseKind = string;\n'
        + 'export type ReleaseRole = string; export type ResourceOperation = string;\n'
        + 'export type ResultAccess = string; export type RootKind = string;\n'
        + 'export type RowField = string; export type SourceCode = string;\n'
        + 'export type StandardModule = string; export type StatementProduction = string;\n'
        + 'export type ThreadCapability = string; export type TokenKind = string;\n'
        + 'export type TransferCapability = string; export type TypeKind = string;\n'
        + 'export type TypeProduction = string; export type UseKind = string;\n');
    return library.input("platform/vocabulary.ts", "platform-vocabulary-1");
}

function privateBinding() {
    const library = new Library('import type { ImplicitlyCopyable, origins, borrow, owned } from "tsonic/core";\n'
        + 'import { move } from "tsonic/core";\n'
        + 'export class PrivateValue<Value extends ImplicitlyCopyable> implements ImplicitlyCopyable {\n'
        + '    private readonly value: Value;\n'
        + '    private constructor(value: Value) { this.value = value; }\n'
        + '}\n'
        + 'export class PrivateRecord<Value> {\n'
        + '    private readonly value: Value;\n'
        + '    private constructor(value: owned<Value>) { this.value = move(value); }\n'
        + '}\n');
    const bound = "Value extends ImplicitlyCopyable";
    library.operation("export declare function protect<" + bound
        + ">(domain: string, value: Value): origins<PrivateValue<Value>, value>;",
        [read, read], "MayFail");
    library.operation("export declare function attach<Owner, " + bound + ">(owner: Owner, slot: PrivateValue<Value>): boolean;",
        [read, read], "Never");
    library.operation("export declare function attached<Owner, " + bound + ">(owner: Owner, slot: PrivateValue<Value>): boolean;",
        [read, read], "Never");
    library.operation("export declare function present<Owner>(owner: Owner, domain: string): boolean;", [read, read], "Never");
    library.operation("export declare function inspect<Owner, " + bound
        + ">(owner: Owner, slot: PrivateValue<Value>, domain: string): origins<Value, slot>;",
        [read, read, read], "MayFail");
    library.operation("export declare function storeRecord<Value>(domain: string, value: owned<Value>)"
        + ": origins<PrivateRecord<Value>, value>;", [read, read], "MayFail");
    library.operation("export declare function attachRecord<Owner, Value>(owner: Owner, slot: PrivateRecord<Value>): boolean;",
        [read, read], "Never");
    library.operation("export declare function attachedRecord<Owner, Value>(owner: Owner, slot: PrivateRecord<Value>): boolean;",
        [read, read], "Never");
    library.operation("export declare function readRecord<Owner, Value>(owner: Owner, slot: PrivateRecord<Value>,"
        + " domain: string): borrow<Value, slot>;", [read, read, read], "MayFail");
    return library.input("platform/private.ts", "platform-private-3");
}

function identityBinding() {
    const library = new Library('import type { ImplicitlyCopyable, owned, uint32 } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'import type { Choice } from "./choice.js";\n'
        + 'export @reference class Authority<Key> { private constructor() {} }\n'
        + 'export class Credential<Key> implements ImplicitlyCopyable {\n'
        + '    private constructor() {}\n'
        + '    same(other: Credential<Key>): boolean { return sameCredential(this, other); }\n'
        + '}\n');
    library.operation("export declare function sameCredential<Key>(left: Credential<Key>, right: Credential<Key>): boolean;",
        [read, read], "Never");
    library.operation("export declare function createAuthority<Key>(domain: string): Authority<Key>;", [read], "MayFail");
    library.operation("export declare function issueCredential<Key>(owner: Authority<Key>, position: owned<uint32>): Credential<Key>;",
        [read, read], "MayFail");
    library.operation("export declare function inspectCredential<Key>(owner: Authority<Key>, value: Credential<Key>): Choice<uint32, boolean>;",
        [read, read], "Never");
    return library.input("platform/identity.ts", "platform-identity-2");
}

function choiceBinding() {
    const library = new Library('import type { borrow, owned, ImplicitlyCopyable } from "tsonic/core";\n'
        + 'import { move } from "tsonic/core";\n'
        + 'class LeftCell<Value> { readonly value: Value;\n'
        + '    private constructor(value: owned<Value>) { this.value = move(value); } }\n'
        + 'class RightCell<Value> { readonly value: Value;\n'
        + '    private constructor(value: owned<Value>) { this.value = move(value); } }\n'
        + 'export class Choice<Left, Right> {\n'
        + '    private readonly cell: LeftCell<Left> | RightCell<Right>;\n'
        + '    private constructor(cell: owned<LeftCell<Left> | RightCell<Right>>) { this.cell = move(cell); }\n'
        + '}\n'
        + 'class First<Value extends ImplicitlyCopyable> implements ImplicitlyCopyable { readonly value: Value;\n'
        + '    private constructor(value: Value) { this.value = value; } }\n'
        + 'class Second<Value extends ImplicitlyCopyable> implements ImplicitlyCopyable { readonly value: Value;\n'
        + '    private constructor(value: Value) { this.value = value; } }\n'
        + 'export class Variant<Left extends ImplicitlyCopyable, Right extends ImplicitlyCopyable> implements ImplicitlyCopyable {\n'
        + '    private readonly cell: First<Left> | Second<Right>;\n'
        + '    private constructor(cell: First<Left> | Second<Right>) { this.cell = cell; }\n'
        + '}\n');
    library.operation("export declare function chooseLeft<Left, Right>(value: owned<Left>): Choice<Left, Right>;",
        [read], "Never");
    library.operation("export declare function chooseRight<Left, Right>(value: owned<Right>): Choice<Left, Right>;",
        [read], "Never");
    library.operation("export declare function isLeft<Left, Right>(choice: Choice<Left, Right>): boolean;",
        [read], "Never");
    library.operation("export declare function leftValue<Left, Right>(choice: Choice<Left, Right>): borrow<Left>;",
        [read], "MayFail");
    library.operation("export declare function rightValue<Left, Right>(choice: Choice<Left, Right>): borrow<Right>;",
        [read], "MayFail");
    library.operation("export declare function takeLeft<Left, Right>(choice: owned<Choice<Left, Right>>): Left;",
        [read], "MayFail");
    library.operation("export declare function takeRight<Left, Right>(choice: owned<Choice<Left, Right>>): Right;",
        [read], "MayFail");
    const bounds = "<Left extends ImplicitlyCopyable, Right extends ImplicitlyCopyable>";
    library.operation("export declare function variantLeft" + bounds + "(value: Left): Variant<Left, Right>;", [read], "Never");
    library.operation("export declare function variantRight" + bounds + "(value: Right): Variant<Left, Right>;", [read], "Never");
    library.operation("export declare function onLeft" + bounds + "(variant: Variant<Left, Right>): boolean;", [read], "Never");
    library.operation("export declare function projectLeft" + bounds + "(variant: Variant<Left, Right>): Left | null;", [read], "Never");
    library.operation("export declare function projectRight" + bounds + "(variant: Variant<Left, Right>): Right | null;", [read], "Never");
    return library.input("platform/choice.ts", "platform-choice-3");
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
    const library = new Library('import type { uint32, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class Words { private constructor() {} }\n');
    library.operation("export declare function allocateWords(capacity: uint32): Words;", [read], "MayFail");
    library.operation("export declare function hashPair(left: uint32, right: uint32): uint32;", [read, read], "Never");
    library.operation("export declare function growWords(source: Words, used: uint32, capacity: uint32): Words;",
        [read, read, read], "MayFail");
    library.operation("export declare function wordCapacity(source: Words): uint32;", [read], "Never");
    library.operation("export declare function readWord(source: Words, index: uint32): uint32;", [read, read], "MayFail");
    library.operation("export declare function writeWord(target: mut<Words>, index: uint32, value: uint32): void;",
        [write, read, read], "MayFail");
    return library.input("platform/words.ts", "platform-words-2");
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
        choiceBinding(), coreBinding(), defaultsBinding(), floatBinding(),
        identityBinding(), inputBinding(), listBinding(),
        nameBinding(), privateBinding(), stringBinding(), unicodeBinding(),
        utf8Binding(), vocabularyBinding(), wideBinding(), wordBinding(),
    ];
}
