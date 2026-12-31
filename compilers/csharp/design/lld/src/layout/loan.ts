import type { Result } from "@program/targets/control/bodies";
import type { BindingRef } from "@core/bodies/structure";
import type { SelectedBody, Storage } from "@program/targets/control/bodies";
import { design } from "../../design.js";
import type { ResultBinding } from "@types/rows/origins";
import type { Shapes } from "./size.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";

export function scalarInput(type: Type, origins: ResultBinding, receiver: boolean, input: uint32): boolean {
    design();
}

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    design();
}

export function carried(program: Program, type: TypeId, read: boolean): boolean {
    design();
}

/** [lld] Read storedLoan and interfaceLoan from the selected Result. Apply this one convention to the declaring signature, direct calls, callable invocations, slot deliveries and a permitted public copy. Only a byref needs a new carrier. */
export function selectedResult(type: Type, result: Result): Type {
    design();
}

/** [lld] Select the existing carrier for a view, interface or read union. For a byref transported as a descriptor, return Loan<T> by value. Otherwise return ref or ref readonly for a byref. A native loan already uses a descriptor. */
export function resultType(type: Type, read: boolean, ownedResult: boolean, descriptor: boolean): Type {
    design();
}

/** [lld] A binding that supplies a stored or interface loan, is captured or crosses suspension needs a durable representation of any byref. Use this test for formals, saved operands, declarations, ranges and iteration items. It does not turn an owned binding into a loan. */
export function retainedLoan(storage: Storage): boolean {
    design();
}

/** [lld] Use the same selected formal for its declaration, direct call and CLR export. A stored, captured or suspended loan requires a stable address. An owned result carries a loan only in a field or a closure environment, and Storage.storedLoan names the inputs behind it. Storage.escapes alone selects no descriptor: a returned native reference and an owned result without a loan keep in or ref, so the callers of Map.remove need no closure. A lazy iterator or a suspending task transports every by-reference input to its activation. Keep an existing view, read sum or callable representation. Scalars travel by value only without address or escape. Signature.homes identifies independent copies explicitly. Their original read inputs can enter an activation by value without introducing a loan for a synthetic binding. Use Signature.homes before Storage. A direct non-retained argument keeps in or ref. AddressRequired by itself requires no closure. Storage.interfaceLoan also requires a stable address for the input underlying a borrowed interface delivery, even when the interface does not escape. The getter cannot capture a CLR byref. */
export function storedInput(body: SelectedBody, id: BindingRef, type: Type): boolean {
    design();
}

/** [lld] Test whether Signature.homes names this original input. Its independent owned home is initialized once by the body. */
export function copiedInput(body: SelectedBody, input: uint32): boolean {
    design();
}

/** [lld] Choose cell fields from shared suppliers. Require at least one whole source, no unknown or projected sources, the same closed payload and a stable cell for each. Only then reserve the source fields. */
export function loanCells(shapes: Shapes): Set<uint32> {
    design();
}
