/** [lld] Use shared fieldsOf for a record carrying loans. Both a structural record and a class can retain an input. */
/** [lld] Inside a method, a parameter supplied directly by a value uses the method's binding. Other positions use the declaring class. */
/** [lld] A class parameter absent from stored values on a class with no loans has no supplier. Close its unused read slots with the immutable static origin and its change slots with EmptyChange. Never apply this to a stored argument. */
/** [lld] A read view parameter of an ordinary input infers the origin arguments from its caller. Retain explicit generic arguments of the source union.
 * A generic application supplied by a library uses its imported type name with the declared arguments. Only a struct emitted by this project has a local specialization.
 */
/** [lld] Let Mojo infer a class reference parameter or constructor origin from its input. Preserve all application type arguments and keep stored fields fully typed. */
/** [lld] A bound loan uses its supplied origin in pointers, spans, union views and optional contents. Never cache a type containing routine bindings by source type alone. */
/** [lld] Before selecting a closed type or variable consult the associated position of the enclosing function. Use the declared receiver and member binding. Descend through generic layouts as for ordinary variables. */
/** [lld] Specialize a tagged owner or companion from the occurrence of the open union. Select each payload by the pattern of the declaring union. A reference to a varying payload inside that declaration uses its own binder and bypasses the cache of closed types. */
/** [lld] Resolve an open text declaration in the scope of the emitted routine or method. A varying parameter retains its pointer loan at both ends of a return. A fixed position uses the concrete text descriptor, even within an otherwise generic family. */
/** [lld] A concrete read loan of host text carries the origin of its bytes. Use the same loan type for a result, field, local and optional payload. Preserve type variable, device and mutable address conventions. */
/** [lld] Use the final native representatives for stored and interface loans. An input kept by one member preserves the same backing and calling convention for the whole family. */
/** [lld] Resolve a method variable against its declaration. A matching class variable selects an owner position. The method positions follow all original owner positions and have a separate declaration. */
/** [lld] Apply only the arguments varying in the selected layout. Resolve a declared variable by its original position and the current family. A fixed position uses the selected closed type even when another parameter had the same first actual. */
/** [lld] Follow each retained type through nominal arguments, list elements and optional payloads. Match absence independently in each union. A stored read of an optional contains the read form of its payload. A parameter accepting such a read uses that same optional by read. A direct read of a type variable uses Mojo read unless the selected place has to escape. */
import type { UnionSupply } from "@program/targets/publication/select";
/** [lld] Identify the owner declaration from its selected class shape. */
/** [lld] Qualify owner parameters by Self only when physically inside the generic struct. A free method has a local type scope. */
/** [lld] Walk the declared type and the closed type together. A variable is identified by declaration and position, never by its substituted value. Specialize a generic class at each use. Keep open types out of the closed cache. */
/** [lld]
 * Owns: Native types and constrained origins for selected signatures and inputs.
 * Excludes: Calculating loan flow from the producer graph.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { RuntimeName } from "../../runtime/catalog.js";
import { SignatureInput, Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";

/** [lld] A mutable loan, an owned value carrying mutable loans, or an owned value with a planned end. */
export function separatePart(link: Link, type: TypeId, position: uint32): boolean {
    design();
}

/** [lld] Count qualifying fields once each. Use individual destinations only from the second qualifying field onwards, including the first in that case. */
export function separateParts(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] A type of the runtime with one type argument. */
export function runtime1(link: mut<Link>, name: RuntimeName, first: Id<Type>): Id<Type> {
    design();
}

/** [lld] The storage of an owned variable that knows whether a value is in it: KeepMaybe for a selected Optional with a planned release. Use the argument of that exact storage form so a type parameter or a box survives. A bare parameter and all other forms use Keep. */
export function keepType(link: mut<Link>, type: TypeId, inside: Id<Type>): Id<Type> {
    design();
}

export function storeType(link: mut<Link>, inside: Id<Type>, keeps: boolean): Id<Type> {
    design();
}

export function origin(link: mut<Link>, change: boolean): Id<Type> {
    design();
}

export function wildcard(link: Link, type: Id<Type>): boolean {
    design();
}

export function usesOrigin(link: Link, type: Id<Type>, change: boolean): boolean {
    design();
}

export function pointerTo(link: mut<Link>, target: Id<Type>, change: boolean): Id<Type> {
    design();
}

/** [lld] The address of an object in a block of its own. Its release is written, so the address has the untracked origin. */
export function objectPointer(link: mut<Link>): Id<Type> {
    design();
}

export function readsLoans(link: Link, type: TypeId): boolean {
    design();
}

export function changesLoans(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] The receiver of the declaring struct with wildcard origins. Inside a shared struct, supply each variable as Self's parameter. Do not cache an open type under a closed identity. */
export function receiverType(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

/** [lld] Append NativeOrigins after the native class arguments. Use the enclosing
 * origin in a field and the ordinary origin for a local value.
 */
export function valueType(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

export function armType(link: mut<Link>, arm: TypeId): Id<Type> {
    design();
}

export function workerResult(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

/** [lld] Apply the read origin to the view. For a typed union read whose contents borrow mutably, supply its mutable origin as the second required argument. The remaining arm origins default to the first read origin. */
/** [lld] A borrowed text arm carries the span of its bytes. */
export function spanArm(link: Link, type: TypeId): boolean {
    design();
}
export function loanType(link: mut<Link>, type: TypeId, change: boolean): Id<Type> {
    design();
}

/** [lld] The type of a payload, projected into its own union declaration when applicable. */
export function payloadType(link: mut<Link>, union: TypeId, arm: TypeId): Id<Type> {
    design();
}

/** [lld] Supply the varying arguments in declaration order before any origins of the read view. */
export function unionInputs(link: mut<Link>, type: TypeId, source: TypeId | null): IdList<Type> {
    design();
}

export function loanRecord(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] Infer the origins of a constructor or input from its actual operands. Generic names in scope remain variables. A bare parameter that has been specialized to a native or user class contributes no argument list. Use the arguments of the selected class in that case. Project field storage from the inferred change positions with storageOrigins. */
export function inferredType(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    design();
}

/** [lld] Whether a variable of the type needs the exact origins. Mojo converts only the origin of a pointer or a span by itself. */
export function exactOrigins(link: mut<Link>, type: Id<Type>): boolean {
    design();
}

/** [lld] The caller supplies a written argument only for an application. A bare variable can stand for an entire closed application. */
export function writtenArgument(link: Link, source: TypeId | null, position: uint32): TypeId | null {
    design();
}

/** [lld] Keep the parameter chosen for a record or union by its shape. Only a class member can take its variable from a method input, so only there look up its declaration position again. */
export function declaredType(link: mut<Link>, source: TypeId | null, type: TypeId): Id<Type> {
    design();
}
export function boundContent(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    content: PassingMode,
    from: Id<Type> | null,
): Id<Type> {
    design();
}

export function declaredContent(link: mut<Link>, source: TypeId | null, type: TypeId, content: PassingMode): Id<Type> {
    design();
}
export function declaredInput(
    link: mut<Link>,
    source: TypeId | null,
    type: TypeId,
    content: PassingMode,
): SignatureInput {
    design();
}
export function contentType(link: mut<Link>, type: TypeId, content: PassingMode): Id<Type> {
    design();
}

/** [lld] Use a whole typed host union only if every supplier has the exact owner or delivers a moved or copied payload. Retain the view for narrower, lent and unknown deliveries. */
/** [lld] A read result proven to point to a whole union uses a pointer to the owner on both sides of the call. For an optional, use that address only when the whole optional substitutes for the result parameter itself. The caller projects a view if needed. A written optional of the parameter still returns an optional loan. Keep pointer origins tied to the supplied owner and project the read at the call once. */
export function wholeResult(link: Link, body: uint32 | null, type: TypeId, mode: PassingMode): boolean {
    design();
}
export function resultPointer(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

/** [lld] One definition serves all applications of a routine, so that an input takes a whole union only if each of them gets one. */
export function wholeInput(link: Link, type: TypeId, body: uint32, position: uint32): boolean {
    design();
}

export function wholeUnion(link: Link, type: TypeId, supply: UnionSupply | null): boolean {
    design();
}

export function inputForm(link: mut<Link>, type: TypeId, content: PassingMode): SignatureInput {
    design();
}

export function resultType(link: mut<Link>, type: TypeId, owned: boolean, change: boolean): Id<Type> | null {
    design();
}

export function whichType(link: mut<Link>, number: uint32): Id<Type> {
    design();
}

export function frameType(link: mut<Link>, body: uint32): Id<Type> {
    design();
}

export function frameTypeAt(link: mut<Link>, position: uint32): Id<Type> {
    design();
}

/** [lld] A read of a type containing an inline cell that would otherwise use an ordinary place is passed as its typed pointer. Use the same convention on calls, function entry and suspended entry. Whole read values, mutable references and device register values retain their own conventions. */
export function cellInput(link: Link, type: TypeId, content: PassingMode): boolean {
    design();
}

export function inferredView(link: mut<Link>, type: TypeId, source: TypeId | null): Id<Type> {
    design();
}

/** [lld] Use a carried origin through all layers of a projected loan, including its optional. */
export function lent(link: mut<Link>, type: TypeId, change: boolean, bound: Id<Type> | null): Id<Type> {
    design();
}

/** [lld] Replace the erased origins of a result by the origins of the record it was read from: Pointer[Row[this.origin_r], origin_of(this)]. */
export function readFrom(link: mut<Link>, type: Id<Type>, read: Id<Type> | null, change: Id<Type> | null): Id<Type> {
    design();
}
/** [lld] The closed form for a retained parameter or the pointee of a native place. A read passed directly to a thin function keeps its inferred origin. */
export function closedInput(link: mut<Link>, type: Id<Type>): Id<Type> {
    design();
}
/** [lld] An interface value comes by its bits, so that a loan of it has the origin that the value carries: source.origin_r. */
export function interfaceLoan(link: Link, type: TypeId, mode: PassingMode): boolean {
    design();
}
/** [lld] List[Pointer[T, _]]: the caller supplies the origins of an input. Keep fixed native pointer conventions. For a specialized record, inferredType then applies storageOrigins to its field storage. */
export function openInput(link: mut<Link>, type: Id<Type>): Id<Type> {
    design();
}
/** [lld] How many origins a view of the union carries: one for each alternative with a loan. */
export function viewOrigins(link: Link, union: TypeId): uint32 {
    design();
}

/** [lld] Whether the struct itself has the parameter. The arguments of a generic class bring their own origins. */
export function ownReads(link: Link, type: TypeId): boolean {
    design();
}

export function ownChanges(link: Link, type: TypeId): boolean {
    design();
}

/** [lld] The stored form of a field. In the struct of its class it has the parameters of the class. */
export function fieldType(link: mut<Link>, type: TypeId, position: uint32): Id<Type> {
    design();
}

/** [lld] ReadOf[K, o] */
export function readLoan(link: mut<Link>, value: Id<Type>, from: Id<Type> | null): Id<Type> {
    design();
}

/** [lld] Ticket[_](value): Mojo takes an argument that has origins of its own from the input. */
export function inferredObject(link: mut<Link>, type: Id<Type>): Id<Type> {
    design();
}

/** [lld] Bind only the origin of the span. Leave all loans inside the element type intact. */
export function spanFrom(link: mut<Link>, span: Id<Type>, origin: Id<Type>): Id<Type> {
    design();
}
