import { FunctionAst, TypeAst, TypeReference } from "foreign";
interface I { find(): void; }
class A implements I { find(test: ast<(x: int32) => boolean>): void {} }