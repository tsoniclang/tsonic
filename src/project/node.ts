import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ExternalParameter } from "../model/external.js";
import { ExternalModule, ExternalOperation } from "./contracts.js";
import type { uint32 } from "../platform/core.js";
import { chooseLeft, chooseRight, type Choice } from "../platform/choice.js";
import { ModuleKey, type ProjectLimits } from "../model/project.js";
import { type ModuleMapping, ProjectRoot } from "./input-data.js";
import { SourceInput, SourceProject } from "../platform/defaults.js";

// A contract pins the exact UTF-16 source, including the export keyword.
class Library {
    private text: string;
    private readonly operations: ExternalOperation[] = [];

    constructor(header: string) {
        this.text = header;
    }

    operation(declaration: string, inputs: readonly ExternalParameter[], failure: "Never" | "MayFail"): void {
        this.operations.push(new ExternalOperation(this.text.length, inputs, failure, "Independent", false, null));
        this.text += declaration + "\n";
    }

    input(packageInstance: string, path: string, revision: string): SourceInput {
        const key = new ModuleKey(packageInstance, path);
        const contract = new ExternalModule(key, revision, this.text, this.operations);
        return new SourceInput(key, path, path, new TextEncoder().encode(this.text), contract);
    }
}

const read = new ExternalParameter("None", "None", false, "Never", "None", null);
const write = new ExternalParameter("Contents", "None", false, "Never", "None", null);

export function coreBinding(packageInstance: string): SourceInput {
    const library = new Library('import type { uint32 } from "tsonic/core";\n'
        + 'export type { uint32, int32, float64, borrow, mut, owned, origins, ImplicitlyCopyable } from "tsonic/core";\n'
        + 'export { move } from "tsonic/core";\n'
        + 'export { Error } from "tsonic/resources";\n');
    library.operation("export declare function isUint32(value: uint32): boolean;", [read], "Never");
    library.operation("export declare function invalidRange(message: string): never;", [read], "MayFail");
    return library.input(packageInstance, "platform/core.ts", "platform-core-5");
}

export function defaultsBinding(packageInstance: string): SourceInput {
    const library = new Library('export { SourceInput, SourceProject } from "../project/input-data.js";\n');
    return library.input(packageInstance, "platform/defaults.ts", "platform-defaults-1");
}

export function inputBinding(packageInstance: string): SourceInput {
    const library = new Library('import type { uint32, uint64, borrow, owned } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export type ByteWidth = uint64;\n'
        + 'export @reference class InputList<Value> { private constructor() {} }\n'
        + 'export class InputWindow<Value> { private readonly items: borrow<InputList<Value>>;\n'
        + '    private constructor(items: InputList<Value>) { this.items = items; } }\n'
        + 'export @reference class InputBytes { private constructor() {} }\n');
    const take = new ExternalParameter("None", "None", true, "Never", "None", null);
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
    return library.input(packageInstance, "platform/input.ts", "platform-input-2");
}

export function utf8Binding(packageInstance: string): SourceInput {
    const library = new Library('import type { uint32 } from "tsonic/core";\n'
        + 'import type { Choice } from "./choice.js";\n'
        + 'import type { InputBytes } from "./input.js";\n'
        + 'import type { SourceText } from "./text.js";\n');
    library.operation("export declare function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean>;",
        [read, read], "MayFail");
    return library.input(packageInstance, "platform/utf8.ts", "platform-utf8-1");
}

export function vocabularyBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/vocabulary.ts", "platform-vocabulary-1");
}

export function privateBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/private.ts", "platform-private-3");
}

export function identityBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/identity.ts", "platform-identity-2");
}

export function choiceBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/choice.ts", "platform-choice-3");
}

export function listBinding(packageInstance: string): SourceInput {
    const library = new Library('import type { uint32, borrow, mut, owned, origins } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class List<Value> { private constructor() {} }\n');
    const take = new ExternalParameter("None", "None", true, "Never", "None", null);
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
    return library.input(packageInstance, "platform/list.ts", "platform-list-4");
}

export function wideBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/wide.ts", "platform-wide-1");
}

export function floatBinding(packageInstance: string): SourceInput {
    const library = new Library('import type { float64, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'import type { NumericBits } from "./bits.js";\n'
        + 'export @reference class FloatCodec { private constructor() {} }\n');
    library.operation("export declare function createFloatCodec(): FloatCodec;", [], "MayFail");
    library.operation("export declare function packFloat(codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits;",
        [write, read, read], "Never");
    library.operation("export declare function unpackFloat(codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64;",
        [write, read, read], "Never");
    return library.input(packageInstance, "platform/ieee.ts", "platform-ieee-1");
}

export function wordBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/words.ts", "platform-words-2");
}

export function stringBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/strings.ts", "platform-strings-2");
}

export function nameBinding(packageInstance: string): SourceInput {
    const library = new Library('import type { uint32, mut } from "tsonic/core";\n'
        + 'import { reference } from "tsonic/core";\n'
        + 'export @reference class Names { private constructor() {} }\n');
    library.operation("export declare function createNames(): Names;", [], "MayFail");
    library.operation("export declare function nameCount(names: Names): uint32;", [read], "Never");
    library.operation("export declare function findName(names: Names, key: string): uint32 | null;", [read, read], "Never");
    library.operation("export declare function nameAt(names: Names, index: uint32): string;", [read, read], "MayFail");
    library.operation("export declare function internName(names: mut<Names>, key: string): uint32 | null;", [write, read], "MayFail");
    return library.input(packageInstance, "platform/names.ts", "platform-names-1");
}

export function unicodeBinding(packageInstance: string): SourceInput {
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
    return library.input(packageInstance, "platform/unicode.ts", "platform-unicode-2");
}

export class FileInput {
    readonly #key: ModuleKey;
    readonly #logicalPath: string;
    readonly #diagnosticPath: string;
    readonly #physicalPath: string;
    readonly #external: ExternalModule | null;

    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, physicalPath: string,
        external: ExternalModule | null = null) {
        this.#external = external;
        this.#key = key;
        this.#logicalPath = logicalPath;
        this.#diagnosticPath = diagnosticPath;
        this.#physicalPath = physicalPath;
    }

    key(): ModuleKey {
        return this.#key;
    }

    logicalPath(): string {
        return this.#logicalPath;
    }

    diagnosticPath(): string {
        return this.#diagnosticPath;
    }

    external(): ExternalModule | null { return this.#external; }

    physicalPath(): string {
        return this.#physicalPath;
    }
}

export class FileFailure {
    readonly #index: uint32;
    readonly #path: string;
    readonly #code: string;

    constructor(index: uint32, path: string, code: string) {
        this.#index = index;
        this.#path = path;
        this.#code = code;
    }

    index(): uint32 {
        return this.#index;
    }

    path(): string {
        return this.#path;
    }

    operation(): "read" {
        return "read";
    }

    code(): string {
        return this.#code;
    }
}

export type FileRead = Choice<SourceProject, FileFailure>;

export function readProject(root: ProjectRoot, files: readonly FileInput[], mappings: readonly ModuleMapping[],
    limits: ProjectLimits, prelude: boolean = true, libraries: readonly SourceInput[] = []): FileRead {
    const inputs: SourceInput[] = [];
    let index: uint32 = 0;
    for (const file of files) {
        const physicalPath = file.physicalPath();
        let bytes: Uint8Array;
        try {
            bytes = readFileSync(physicalPath);
        } catch (error: unknown) {
            if (error instanceof Error && "code" in error && typeof error.code === "string") {
                return chooseRight<SourceProject, FileFailure>(new FileFailure(index, physicalPath, error.code));
            }
            throw error;
        }
        inputs.push(new SourceInput(file.key(), file.logicalPath(), file.diagnosticPath(), bytes, file.external()));
        index += 1;
    }
    for (const library of libraries) inputs.push(library);
    return chooseLeft<SourceProject, FileFailure>(new SourceProject(root, inputs, mappings, limits, prelude));
}

// Paths are relative to the supplied src directory. Every body is a library root.
const frontendSources: readonly string[] = [
    "index.ts",
    "binding/binding-rows.ts", "binding/closure.ts", "binding/components.ts", "binding/links.ts",
    "binding/locals.ts", "binding/modules.ts", "binding/paths.ts", "binding/relative.ts",
    "binding/resolve-names.ts", "binding/scopes.ts", "binding/type-order.ts",
    "check/access.ts", "check/action-columns.ts", "check/action-kinds.ts", "check/application.ts",
    "check/argument-preview.ts", "check/arithmetic.ts", "check/bodies.ts", "check/body-data.ts",
    "check/body-mark.ts", "check/call-actions.ts", "check/call-targets.ts", "check/calls.ts",
    "check/captures.ts", "check/closures.ts", "check/collections.ts", "check/conditions.ts",
    "check/contexts.ts", "check/continuations.ts", "check/control.ts", "check/dependencies.ts",
    "check/effects.ts", "check/environment.ts", "check/expressions.ts", "check/external.ts",
    "check/failures.ts", "check/flow-actions.ts", "check/flow-facts.ts", "check/flow-journal.ts",
    "check/fragments.ts", "check/grants.ts", "check/guards.ts", "check/handlers.ts", "check/header-uses.ts",
    "check/indexing.ts", "check/inference.ts", "check/initialization.ts", "check/inputs.ts",
    "check/instances.ts", "check/interfaces.ts", "check/invocation.ts", "check/literals.ts",
    "check/loan-sources.ts", "check/loans.ts", "check/locals.ts", "check/loops.ts", "check/members.ts",
    "check/module-constants.ts", "check/operand-exits.ts", "check/operands.ts", "check/operations.ts",
    "check/places.ts", "check/position.ts", "check/preparation.ts", "check/receiver.ts", "check/refinement.ts",
    "check/release-profile.ts", "check/release.ts", "check/resources.ts", "check/retention.ts",
    "check/scope-exits.ts", "check/selection.ts", "check/session.ts", "check/sites.ts", "check/specialize.ts",
    "check/statements.ts", "check/static-inputs.ts", "check/storage-actions.ts", "check/transport.ts",
    "check/witnesses.ts",
    "checked/call-operations.ts", "checked/constant.ts", "checked/data.ts", "checked/declarations.ts",
    "checked/exits.ts", "checked/finalize.ts", "checked/interface-delivery.ts", "checked/member-operations.ts",
    "checked/observations.ts", "checked/operation-targets.ts", "checked/operations.ts", "checked/outcome.ts",
    "checked/program.ts", "checked/references.ts", "checked/source.ts", "checked/type-observations.ts",
    "checked/use-fields.ts", "checked/use-kinds.ts", "checked/use-targets.ts", "checked/use-values.ts",
    "checked/use.ts",
    "evaluate/cleanup.ts", "evaluate/collections.ts", "evaluate/constants.ts", "evaluate/continuations.ts",
    "evaluate/delivery.ts", "evaluate/eligibility.ts", "evaluate/evaluation.ts", "evaluate/execute.ts",
    "evaluate/facts.ts", "evaluate/frame.ts", "evaluate/functions.ts", "evaluate/operands.ts",
    "evaluate/release.ts", "evaluate/slots.ts", "evaluate/storage.ts",
    "model/admission.ts", "model/charges.ts", "model/codes.ts", "model/core.ts", "model/diagnostics.ts",
    "model/digits.ts", "model/external.ts", "model/id-lists.ts", "model/ids.ts", "model/issues.ts",
    "model/limits.ts", "model/operators.ts", "model/order.ts", "model/project.ts", "model/range.ts",
    "model/source.ts", "model/span.ts", "model/token.ts", "model/type-kinds.ts", "model/type-names.ts",
    "platform/bits.ts", "platform/pair-index.ts", "platform/stack.ts", "platform/text-index.ts",
    "platform/text.ts", "platform/uint32-vector.ts",
    "project/contracts.ts", "project/input-data.ts", "project/input.ts",
    "signatures/annotations.ts", "signatures/capabilities.ts", "signatures/contracts.ts",
    "signatures/external.ts", "signatures/headers.ts", "signatures/inputs.ts", "signatures/interfaces.ts",
    "signatures/kinds.ts", "signatures/origin-paths.ts", "signatures/origins.ts", "signatures/static.ts",
    "signatures/storage.ts", "signatures/threads.ts", "signatures/type-syntax.ts",
    "syntax/builder.ts", "syntax/characters.ts", "syntax/declarations.ts", "syntax/escapes.ts",
    "syntax/events.ts", "syntax/expressions.ts", "syntax/forms.ts", "syntax/grammar.ts", "syntax/modules.ts",
    "syntax/numbers.ts", "syntax/punctuation.ts", "syntax/scan.ts", "syntax/statements.ts", "syntax/tree.ts",
    "syntax/types.ts",
    "types/arithmetic.ts", "types/bounds.ts", "types/formation.ts", "types/literals.ts", "types/numbers.ts",
    "types/origin-projection.ts", "types/origins.ts", "types/patterns.ts", "types/relations.ts", "types/substitution.ts",
    "types/type-rows.ts", "types/value.ts",
];

export function readFrontend(packageInstance: string, sourceDirectory: string, limits: ProjectLimits): FileRead {
    const files: FileInput[] = [];
    const roots: ModuleKey[] = [];
    for (const path of frontendSources) {
        const key = new ModuleKey(packageInstance, path);
        files.push(new FileInput(key, path, path, join(sourceDirectory, path)));
        roots.push(key);
    }
    const libraries = [
        choiceBinding(packageInstance), coreBinding(packageInstance), defaultsBinding(packageInstance), floatBinding(packageInstance),
        identityBinding(packageInstance), inputBinding(packageInstance), listBinding(packageInstance),
        nameBinding(packageInstance), privateBinding(packageInstance), stringBinding(packageInstance), unicodeBinding(packageInstance),
        utf8Binding(packageInstance), vocabularyBinding(packageInstance), wideBinding(packageInstance), wordBinding(packageInstance),
    ];
    for (const library of libraries) roots.push(library.key());
    return readProject(ProjectRoot.library(roots), files, [], limits, false, libraries);
}
