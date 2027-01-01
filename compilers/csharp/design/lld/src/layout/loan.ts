import { design } from "../design.js";
import type { Representatives } from "@program/targets/definitions";
import type { UnionSupply } from "@program/targets/publication/select";
import { type Shapes } from "./size.js";
import type { BindingRef } from "@core/bodies/structure";
import { type Result, type SelectedBody, type Storage } from "@program/targets/control/bodies";
import type { ResultBinding } from "@types/rows/origins";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { Type } from "../tree/type.js";

export function scalarInput(type: Type, origins: ResultBinding, receiver: boolean, input: uint32): boolean {
    design();
}

export function loan(program: Program, id: TypeId, read: boolean): boolean {
    design();
}

/** [lld] A slice carries its own view. A read of a callable, interface, scalar or native nullable payload carries the delivered value. Exclude these results from field loan cells and from byref binding of call expressions. */
export function carried(program: Program, type: TypeId, read: boolean): boolean {
    design();
}

/** [lld] Accept only the shared supplier class consisting of complete unions of this layout. Escape affects the lifetime and never proves the layout. */
export function wholeUnion(supply: UnionSupply | null): boolean {
    design();
}

/** [lld] Decide once by the selected read binding and all its suppliers whether the caller can supply a complete union. Temporary values require a synchronous nonescaping input. Read the actual narrower source types at the signature position including any receiver. All present payloads must fit 16 bytes after field alignment, including the stride of nested inline records. The chosen cell set belongs to the caller’s target layout. Reject missing sources, retained fields and unknown layouts. */
export function unionInput(shapes: Shapes, body: SelectedBody, id: BindingRef): boolean {
    design();
}

/** [lld] Use the selected result suppliers for direct bodies. Keep an exact whole read as a reference, using Loan<U> for selected result storage or interface delivery. When only the original supplier outlives the call, a direct ref readonly return preserves the loan. Function and interface calls without an exact answer use the common descriptor. Preserve the existing convention for other types. */
export function selectedResult(groups: Representatives, type: Type, result: Result, supply: UnionSupply | null): Type {
    design();
}

export function unionLoan(type: Type): Type {
    design();
}

export function bindingLoan(type: Type): boolean {
    design();
}

export function lendsOptional(type: Type): boolean {
    design();
}

export function optionalLoan(type: Type): Type {
    design();
}

/** [lld] Select the existing carrier for a view, interface or read union. Return a read of a native nullable by value, including a default or a lifted payload. Return a number by value too, except where an application gives it to a type parameter and the one body stores the loan: that body returns Loan<T>. For a byref transported as a descriptor, return Loan<T> by value. Otherwise return ref or ref readonly for a byref. A native loan already uses a descriptor. */
export function resultType(type: Type, read: boolean, ownedResult: boolean, descriptor: boolean): Type {
    design();
}

/** [lld] Test whether Signature.homes names this original input. Its independent owned home is initialized once by the body. */
export function copiedInput(body: SelectedBody, input: uint32): boolean {
    design();
}

/** [lld] A binding that supplies a stored or interface loan, is captured or crosses suspension needs a durable representation of any byref. Use this test for formals, saved operands, declarations, ranges and iteration items. It does not turn an owned binding into a loan. */
export function retainedLoan(groups: Representatives, storage: Storage): boolean {
    design();
}

/** [lld] Use the same selected formal for its declaration, direct call and CLR export. A stored, captured or suspended loan requires a stable address. An owned result carries a loan only in a field or a closure environment, and Storage.storedLoan names the inputs behind it. Storage.escapes alone selects no descriptor: a returned native reference and an owned result without a loan keep in or ref, so the callers of Map.remove need no closure. A lazy iterator or a suspending task transports every by-reference input to its activation. For a read union use the binding supplier. A complete union needs the same typed location as other loans on retention or suspension. Supplier escape describes the lifetime of the referent. Use Storage to decide whether the input has to carry a descriptor. A mixed read already has its descriptor. Keep an existing view or callable representation. Scalars travel by value only without address or escape. Signature.homes identifies independent copies explicitly. Their original read inputs can enter an activation by value without introducing a loan for a synthetic binding. Use Signature.homes before Storage. A direct non-retained argument keeps in or ref. AddressRequired by itself requires no closure. Storage.interfaceLoan also requires a stable address for the input underlying a borrowed interface delivery, even when the interface does not escape. The getter cannot capture a CLR byref. */
export function storedInput(shapes: Shapes, body: SelectedBody, id: BindingRef, type: Type): boolean {
    design();
}

/** [lld] Choose cell fields from shared suppliers. Require at least one whole source, no unknown or projected sources, the same closed payload and a stable cell for each. Only then reserve the source fields. */
export function loanCells(shapes: Shapes): Set<uint32> {
    design();
}
