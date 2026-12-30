import type { uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";

export const methodsName = "methods";
export const valueName = "value";
export const releaseName = "release";
export const stepName = "step";

// Positions belong to the contract. A spelling such as then cannot make an interface a promise.
export function memberName(position: uint32): string {
    return concat("$m", decimal(position));
}
