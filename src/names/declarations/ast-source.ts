// The second part of the source of the language: the classes that `ast` gives. Nothing of it is special to the checker.
import type { mut } from "../../platform/core.js";
import { appendRow, type List } from "../../platform/list.js";
import { appendText, type TextPieces } from "../../platform/unicode.js";

export const astName = "ast";
// What an `ast` parameter is in the body of its function.
export const quotedClass = "FunctionAst";
export const referenceName = "TypeReference";

// The names that a program can use. `LaterType` and `LaterExpression` are not exported, so no name leads to them.
export function appendAstNames(names: mut<List<string>>): void {
    appendRow(names, astName);
    appendRow(names, referenceName);
    appendRow(names, "TypeAst");
    appendRow(names, "BasicType");
    appendRow(names, "ListType");
    appendRow(names, "ArrayType");
    appendRow(names, "MapType");
    appendRow(names, "UnionType");
    appendRow(names, "RecordType");
    appendRow(names, "ClassType");
    appendRow(names, "FieldAst");
    appendRow(names, "ConstructorAst");
    appendRow(names, "InputAst");
    appendRow(names, quotedClass);
    appendRow(names, "ExpressionAst");
    appendRow(names, "InputRead");
    appendRow(names, "FieldRead");
    appendRow(names, "WrittenValue");
    appendRow(names, "OperationAst");
}

// `evaluate/operations/describe` makes the objects by the names of these classes and fields.
export function appendAst(text: mut<TextPieces>): void {
    appendText(text, "export declare function ast<T>(): TypeAst;\n");
    appendText(text, "export declare function ast(reference: TypeReference): TypeAst;\n");
    appendText(text, "export class TypeReference implements ImplicitlyCopyable {\n");
    appendText(text, "    private readonly type: uint32;\n");
    appendText(text, "    private constructor(type: uint32) { this.type = type; }\n");
    appendText(text, "    same(other: TypeReference): boolean { return this.type === other.type; }\n");
    appendText(text, "}\n");
    appendText(text, "export type TypeAst = BasicType | ListType | ArrayType | MapType | UnionType | RecordType | ClassType | LaterType;\n");
    appendText(text, "@reference export class BasicType { readonly name: string;\n");
    appendText(text, "    private constructor(name: string) { this.name = name; } }\n");
    appendText(text, "@reference export class ListType { readonly element: TypeReference;\n");
    appendText(text, "    private constructor(element: TypeReference) { this.element = element; } }\n");
    appendText(text, "@reference export class ArrayType { readonly element: TypeReference; readonly length: uint32;\n");
    appendText(text, "    private constructor(element: TypeReference, length: uint32) { this.element = element; this.length = length; } }\n");
    appendText(text, "@reference export class MapType { readonly key: TypeReference; readonly value: TypeReference;\n");
    appendText(text, "    private constructor(key: TypeReference, value: TypeReference) { this.key = key; this.value = value; } }\n");
    appendText(text, "@reference export class UnionType { readonly members: TypeReference[]; readonly absent: boolean;\n");
    appendText(text, "    private constructor(members: owned<TypeReference[]>, absent: boolean) { this.members = move(members); this.absent = absent; } }\n");
    appendText(text, "@reference export class RecordType { readonly fields: FieldAst[];\n");
    appendText(text, "    private constructor(fields: owned<FieldAst[]>) { this.fields = move(fields); } }\n");
    appendText(text, "@reference export class ClassType { readonly fields: FieldAst[]; readonly construction: ConstructorAst | null;\n");
    appendText(text, "    readonly hidden: boolean; readonly drop: boolean; readonly finish: boolean;\n");
    appendText(text, "    private constructor(fields: owned<FieldAst[]>, construction: owned<ConstructorAst | null>, hidden: boolean, drop: boolean, finish: boolean) {\n");
    appendText(text, "        this.fields = move(fields); this.construction = move(construction); this.hidden = hidden; this.drop = drop; this.finish = finish; } }\n");
    appendText(text, "@reference class LaterType { private constructor() {} }\n");
    appendText(text, "@reference export class FieldAst { readonly name: string; readonly type: TypeReference;\n");
    appendText(text, "    private constructor(name: string, type: TypeReference) { this.name = name; this.type = type; } }\n");
    appendText(text, "@reference export class ConstructorAst { readonly inputs: InputAst[]; readonly missing: FieldAst[];\n");
    appendText(text, "    private constructor(inputs: owned<InputAst[]>, missing: owned<FieldAst[]>) { this.inputs = move(inputs); this.missing = move(missing); } }\n");
    appendText(text, "@reference export class InputAst { readonly name: string; readonly type: TypeReference; readonly owned: boolean; readonly rest: boolean;\n");
    appendText(text, "    private constructor(name: string, type: TypeReference, owned: boolean, rest: boolean) { this.name = name; this.type = type; this.owned = owned; this.rest = rest; } }\n");
    appendText(text, "@reference export class FunctionAst { readonly inputs: TypeReference[]; readonly result: ExpressionAst;\n");
    appendText(text, "    private constructor(inputs: owned<TypeReference[]>, result: owned<ExpressionAst>) { this.inputs = move(inputs); this.result = move(result); } }\n");
    appendText(text, "export type ExpressionAst = InputRead | FieldRead | WrittenValue | OperationAst | LaterExpression;\n");
    appendText(text, "@reference export class InputRead { readonly position: uint32; readonly type: TypeReference;\n");
    appendText(text, "    private constructor(position: uint32, type: TypeReference) { this.position = position; this.type = type; } }\n");
    appendText(text, "@reference export class FieldRead { readonly object: ExpressionAst; readonly name: string; readonly type: TypeReference;\n");
    appendText(text, "    private constructor(object: owned<ExpressionAst>, name: string, type: TypeReference) { this.object = move(object); this.name = name; this.type = type; } }\n");
    appendText(text, "@reference export class WrittenValue { readonly text: string; readonly type: TypeReference;\n");
    appendText(text, "    private constructor(text: string, type: TypeReference) { this.text = text; this.type = type; } }\n");
    appendText(text, "@reference export class OperationAst { readonly name: string; readonly inputs: ExpressionAst[]; readonly type: TypeReference;\n");
    appendText(text, "    private constructor(name: string, inputs: owned<ExpressionAst[]>, type: TypeReference) { this.name = name; this.inputs = move(inputs); this.type = type; } }\n");
    appendText(text, "@reference class LaterExpression { private constructor() {} }\n");
}
