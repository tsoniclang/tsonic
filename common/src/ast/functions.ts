import { reference } from "lang:classes";
import type { TypeReference } from "./types";
import type { ExpressionAst } from "./expressions";

@reference
export class FunctionAst {
    readonly inputs: TypeReference[];
    readonly result: ExpressionAst;

    private constructor(inputs: owned<TypeReference[]>, result: owned<ExpressionAst>) {
        this.inputs = move(inputs);
        this.result = move(result);
    }
}
