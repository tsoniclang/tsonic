import type { Suggestion } from "@program/targets/selection/suggestions";
import { type Use } from "@program/targets/control/events";
import { design } from "../../../design.js";
import { type SelectedBody, type Binding } from "@program/targets/control/bodies";
import { BindingRef } from "@core/bodies/structure";
import type { Layout } from "../../layout/layout.js";
import { Type } from "../../tree/type.js";
import { type List } from "@platform/list";
import type { Refusal } from "@program/targets/refusal";
import { type Routine, Variable } from "../../tree/routine.js";
import type { PassingMode } from "@types/rows/type-rows";

/** [lld] Read the binding by its own body reference. No numbering relationship to a native local is assumed. */
export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    design();
}

/** [lld] Choose a CLR list, private array or borrowed range from storage.list and requiresBacking. The representative group’s stored-loan obligation excludes a transient span. A null list answer keeps the standard representation. A slice with requiresBacking keeps its managed descriptor, even if the caller itself does not return the full input. Keep the range descriptor for a borrowed interface delivery just as for a stored field. A Span cannot be the receiver in a retained Binding. */
export function listHome(layout: Layout, binding: Binding, type: Type): Type {
    design();
}

/** [lld] Native local, parameter, retained owner or cell at each binding. Treat an escaping struct receiver like any other retained input. Give its static helper an explicit Loan<T> parameter so projections retain the original owner without capturing a struct this or a byref. For a direct closure refer to each captured field through the context parameter. A nested local function can capture this parameter safely. Use the field as backing for a borrowed capture. Lexical routines already have the selected spelling in their caller. */
/** [lld] Emit the shared authored spelling exactly, or join the ordered words in camel case. Escape the resulting C# identifier once. */
function localName(names: Suggestion, position: uint32): string {
    design();
}

/** [lld] Keep the first suggestion and the distinct alternatives of a generated binding or saved expression, in shared order, for collision resolution among live declarations. Try alternatives even for names fixed before printing, including parameters and captured values. */
export function nameLocal(routine: mut<Routine>, slot: uint32, names: Suggestion | null): void {
    design();
}

/** [lld] Use the shared binding name if present and its suggestion for necessary storage. Preserve the same name when selecting a stored or copied input. Reserve authored spellings before generated names. */
export class Homes {
    /** [lld] Native variable index per selected binding position. No proof positions enter this table. */
    variables: uint32[];
    /** [lld] Native slot to its only possible value for synthetic, address-free declarations of absence. */
    singletons: Map<uint32, uint32>;
    /** [lld] Selected binding to ordinary method index, fixed before projecting physical cleanup. */
    functions: Map<uint32, uint32>;
    /** [lld] Physical obligations for the single cleanup projection. */
    releases: List<BindingRef>;

    issue: Refusal | null;

    /** [lld] Reserve names and representations in SelectedBody.bindings order. Read actual storage and support requirements, including captured and suspended places. Reserve the iterator activation names Produce, Interrupted and CloseUnopened before allocating user fields. Only an iterator or a task with suspension carries its receiver as the first activation input. The presence of an outcome type alone says nothing about suspension. */
    constructor(body: SelectedBody, layout: mut<Layout>, routine: mut<Routine>) {
        design();
    }

    /** [lld] Assign capture names after allocating all variables. Use lexical names for local functions and context fields for ordinary closures. */
    private nameCaptures(body: SelectedBody, layout: Layout, routine: mut<Routine>): void {
        design();
    }

    /** [lld] Native variable index for the selected binding. */
    local(id: BindingRef): uint32 {
        design();
    }

    /** [lld] Reserve a local function for a directCallOnly initializer whose captures can use the original C# locals. Retain all other callable storage. Use the environment form if a nested capture needs a stored loan. A local function cannot expose the address of a stack capture to an inner environment. Use a managed capture for an interface loan as well as a stored field loan. A byref cannot be captured in an interface getter. Read the selected binding name through this.local(id). Only binding positions index Homes.functions. */
    private reserveLocal(body: SelectedBody, layout: mut<Layout>, row: Routine, id: BindingRef): uint32 | null {
        design();
    }

    /** [lld] Read the precise borrowed capture, excluding stack-only values, byref parameters, projections, saved or transferred values and temporaries. Only capture a local directly if the lexical function will use the same representation as its caller. A concrete union cannot stand in for a UnionLoan capture. Use the normal closure environment when representations differ. Translate the captured binding with this.local before reading its native variable. */
    private capturedName(body: SelectedBody, row: Routine, use: Use): string | null {
        design();
    }

    /** [lld] Replace the variable of one binding while a departure is written. It changes no other binding and no captured field. */
    rebind(this: mut<Homes>, id: BindingRef, local: uint32): void {
        design();
    }
}

/** [lld] Include only CLR representations with physical storage obligations, such as leased buffers. Empty for collector-only storage. Logical ends stay in either case. */
export function retained(homes: Homes): borrow<List<BindingRef>, homes> {
    design();
}

/** [lld] Native parameter mode for a byref, scalar value, view or owned input. */
export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    design();
}

/** [lld] Select the CLR parameter modifier for an owned input or a loan of the selected shape. */
export function mode(content: PassingMode, interior: boolean): string {
    design();
}

/** [lld] Read ConstructorBody.receiver for constructed storage and Signature.receiver for ordinary members. Reserve the erased native signature once. Reserve a separate record’s empty CLR constructor for backing allocation. A member whose receiver is also the first input to a separate suspension activation has an explicit receiver so its body refers to that input. Retain an authored hook on its record whenever representable. */
/** [lld] Reserve storage protocol signatures on retained products before assigning an authored instance method. */
/** [lld] Reuse the reserved constructor only for another application of the same admitted product with an identical CLR signature. Preserve explicit receiver factories for unrepresentable members. */
/** [lld] Compare against the zero-input signature of each actual storage operation after erasing the receiver. The static storage policy has explicit interface implementations and reserves no authored method name. */
/** [lld] Reserve a legal instance signature before body emission. Defer the extra receiver lifetime restriction on a byref result until all returned places are available. */
export function reserveMember(layout: mut<Layout>, row: mut<Routine>, body: SelectedBody): void {
    design();
}

/** [lld] CLR name and parameter signature after erasure, excluding the result. Use one separator before ctor so the reservation of empty backing constructors uses the same key. */
function memberKey(row: Routine, receiver: uint32): string {
    design();
}

/** [lld] Select the concrete binding by its host ordinal. A read approved by the whole input or temporary input rule uses a readonly ref before ordinary retained-loan and input handling. Capture creation uses the same binding as the body. Keep shared storage, authored identity, conditional and release facts. */
/** [lld] Retain the selected open origin on each local so its departure and staging copies keep the same type. */
export function bindingSlot(layout: Layout, body: SelectedBody, id: BindingRef, type: Type): Variable {
    design();
}

/** [lld] Apply storedInput to the formal slot, including a borrowed receiver. Preserve its authored name. A constructor creates its receiver locally. Use the original input number when checking for an independent home. Preserve the value input as a source for initialization, without a loan descriptor. */
function installInput(
    layout: mut<Layout>,
    routine: mut<Routine>,
    body: SelectedBody,
    id: BindingRef,
    slot: uint32,
): void {
    design();
}

/** [lld] One CLR span representation for read and write projections from fixed storage, stack-only parameters and local ranges. */
export function spanType(type: Type, mutable: boolean): Type {
    design();
}
