import { Rows, Columns } from "./library.js";
function unused(left: Rows<2,3>, right: Columns<3,4>): Rows<2,4> { return left * right; }
function product(left: Rows<2,3>, right: Columns<3,4>): Rows<2,4> { return left * right; }
export function run(): int32 {
    let left = new Rows<2,3>(1);
    let right = new Columns<3,4>(2);
    let result = product(left, right);
    return result.value;
}