import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Money { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](left: Money, right: Money): Money { return new Money(left.n + right.n); } }
function w(test: ast<(x: Money) => int32>): void {}
export function run(): void { w(x => (x + x).n); }