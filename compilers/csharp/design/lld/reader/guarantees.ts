import { design } from "../design.js";
import { Assembly } from "./packages/assemblies";
import { Type } from "./packages/signatures";
import { Item } from "./links";

export function noCondition(source: Assembly, owner: string, parent: uint32, result: Type, inputs: Type[]): boolean {
    design();
}

export function operation(item: mut<Item>, source: Assembly, result: Type, inputs: Type[]): void {
    design();
}
