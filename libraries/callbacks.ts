import { Type } from "./metadata/signatures";

export function callback(type: Type): boolean {
    if (type.name === "System.Action" || type.name.startsWith("System.Action\u0060") ||
        type.name.startsWith("System.Func\u0060") || type.name.endsWith("Handler") ||
        type.name === "System.Delegate" || type.name.startsWith("System.Predicate\u0060")) { return true; }
    for (const arg of type.args) { if (callback(arg)) { return true; } }
    return false;
}
