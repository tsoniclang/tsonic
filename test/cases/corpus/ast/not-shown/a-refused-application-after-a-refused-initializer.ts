import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Box<T extends int32 | float64> { x: T; constructor(x: T) { this.x = x; } @drop close(this: mut<Box<T>>): void { this.x / 2; } }
const bad: int32 = true;
const f = ast<Box<string>>();
function other(): int32 { return true; }