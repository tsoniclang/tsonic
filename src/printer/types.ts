import type { Type } from "../tree/type.js";
import type { Variable } from "../tree/routine.js";

export function typeName(type: Type): string {
    const name = type.indirect ? `Owner<${type.keyword}>` : type.keyword;
    return type.address ? `Address<${name}>` : name;
}

export function local(variable: Variable, slot: uint32): string {
    const type = typeName(variable.type);
    if (variable.mode === "") return `${type} v${slot} = default!;`;
    const mode = variable.mode === "in " ? "ref readonly" : "ref";
    return `scoped ${mode} ${type} v${slot} = ref global::System.Runtime.CompilerServices.Unsafe.NullRef<${type}>();`;
}
