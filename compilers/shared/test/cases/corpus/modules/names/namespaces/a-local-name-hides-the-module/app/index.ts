import * as tools from "./tools";
class Box { readonly ten: int32; constructor() { this.ten = 3; } }
export function run(): int32 { const tools = new Box(); return tools.ten; }