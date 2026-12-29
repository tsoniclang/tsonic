import { reference } from "lang:classes";
import type { TypeReference } from "./types";

export type ExpressionAst = InputRead | FieldRead | WrittenValue | OperationAst | UnrecognizedExpression;

@reference
export class InputRead {
    readonly position: uint32;
    readonly type: TypeReference;

    private constructor(position: uint32, type: TypeReference) {
        this.position = position;
        this.type = type;
    }
}

@reference
export class FieldRead {
    readonly object: ExpressionAst;
    readonly name: string;
    readonly type: TypeReference;

    private constructor(object: owned<ExpressionAst>, name: string, type: TypeReference) {
        this.object = move(object);
        this.name = name;
        this.type = type;
    }
}

@reference
export class WrittenValue {
    readonly text: string;
    readonly type: TypeReference;

    private constructor(text: string, type: TypeReference) {
        this.text = text;
        this.type = type;
    }
}

@reference
export class OperationAst {
    readonly name: string;
    readonly inputs: ExpressionAst[];
    readonly type: TypeReference;

    private constructor(name: string, inputs: owned<ExpressionAst[]>, type: TypeReference) {
        this.name = name;
        this.inputs = move(inputs);
        this.type = type;
    }
}

@reference
class UnrecognizedExpression {
    private constructor() {}
}
