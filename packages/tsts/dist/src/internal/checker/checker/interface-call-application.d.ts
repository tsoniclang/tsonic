import type { GoSlice, GoPtr } from "../../../go/compat.js";
import type { ResolvedInterfaceCallOccurrence } from "../selected-call-contracts.js";
import type { InterfaceType, Signature, Type } from "../types.js";
import type { Checker } from "./state.js";
export interface InterfaceCallApplication {
    readonly application: Type;
    readonly target: Type;
    readonly owner: InterfaceType;
    readonly parameters: GoSlice<GoPtr<Type>>;
    readonly arguments: GoSlice<GoPtr<Type>>;
}
export declare function interfaceCallOccurrence(checker: Checker, application: InterfaceCallApplication, declarationSignature: Signature, memberSignature: Signature, reserveSlot?: () => void): ResolvedInterfaceCallOccurrence | undefined;
export declare function selectedMethodOccurrence(checker: Checker, application: InterfaceCallApplication, memberSignature: Signature): ResolvedInterfaceCallOccurrence | undefined;
//# sourceMappingURL=interface-call-application.d.ts.map