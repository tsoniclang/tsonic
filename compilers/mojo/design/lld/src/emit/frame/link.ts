/** [lld] Use the same native movement and release bounds on an associated type as on an ordinary parameter. Bind the remaining variables in their original order. */
/** [lld] Combine the static traits demanded by a routine parameter with the independently selected copy, movement and release constraints at that original formal position. */
/** [lld] For the two declarations of a shared tagged union bind the same varying parameters from the source alias or open definition, falling back to projected arm names. Place native bounds on each varying parameter in front of the existing origin parameters. */
/** [lld] Read Definitions.formals separately for the owner and routine. Take a name by original position before projecting varying positions. Style the declared name as a type, and bind every use to the same native parameter. */
/** [lld] Select the trait Planned or Failing for a varying planned owner. Native values use the required copy or move capability together with Deinitable. */
/** [lld] For a free generic method allocate the varying owner variables followed by the varying method variables. Count original owner positions before projecting the method variables. */
/** [lld] Allocate parameters in original declaration order for exactly the positions varying in this family. Keep the positions of a free method independent of its owner layout. */
import type { owned } from "@platform/core";
/** [lld] An item or plain type name delivered for storage moves into its destination without a borrowed whole-union conversion. */
/** [lld] Select native constraints from the same representation requirement used when separating declarations. */
import type { Run } from "../../tree/run.js";
/** [lld] Intern functions and types by their final representative. Keep the actual arguments of individual references separate from that binding. */
/** [lld] Preserve the exported symbol. Apply the type convention to imported type aliases and the value convention to imported operations and constants. */
import type { Origin } from "@core/storage/origin";
/** [lld]
 * Owns: Module bindings, native dependency requests and source locations.
 * Excludes: Data flow or call selection.
 */

import { type DeviceVariant, KernelOutput } from "./kernel.js";
import { design } from "../../../design.js";
import { PairIndex } from "@base/identity/pair-index";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ConstantId } from "@core/storage/constant";
import type { ClosureId, InstanceId, ModuleConstantId } from "@core/storage/key";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program, SourceSite } from "@program/rows/program";
import type { ModuleId } from "@source/project";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { OutputNames } from "../../selection/names.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import type { Item } from "../../tree/item.js";
import { Tree } from "../../tree/tree.js";
import { Type, type TypeName, TypeParameter } from "../../tree/type.js";

export function placeText(program: Program, site: SourceSite): string {
    design();
}

export class Link {
    promotions: PairIndex;
    /** [lld] A position for each pair of a view and the arms that are left. */
    narrowed: PairIndex;
    /** [lld] By this position and the wanted union: the one function of the module that converts the view. */
    readers: PairIndex;
    tree: Tree;
    gpu: KernelOutput;
    /** [lld] A single live variant from entry to one feature leaf through its submission. Absent in ordinary host code. */
    variant: DeviceVariant | null;
    /** [lld] Require the leaf that owns provider, selected answers, native names and diagnostics. */
    current(): borrow<DeviceVariant, this> {
        design();
    }
    /** [lld] Restrict device ABI decisions to emission of that leaf's device routines. */
    inDevice(): boolean {
        design();
    }

    readonly test: boolean;
    readonly program: borrow<Program, program>;
    readonly layout: borrow<Layout, layout>;
    readonly names: borrow<OutputNames, names>;
    variables: Run<TypeParameter> | null;
    constructorArguments: Run<Type> | null;
    genericOwner: TypeId | null;
    /** [lld] The method whose body is written inside a struct. */
    memberRoutine: InstanceId | null;

    genericRoutine: InstanceId | null;
    genericContract: uint32 | null;
    constraint(this: mut<Link>, type: TypeId): Id<Type> {
        design();
    }
    inside: boolean;
    /** [lld] The error type of the function that is being written, where its caller chooses it. Otherwise null. */
    // Compile-time step and the error that varies with its application.
    operationBindings: IdList<Binding>;
    stepBinding: Id<Binding> | null;
    stepError: Id<Type> | null;
    raises: Id<Type> | null;

    /** [lld] The first field that a move takes out of a Keep whose type Mojo ends by itself. `emitModule` refuses the module there with MOJO_MOVE. */
    hole: SourceSite | null;
    localAdapters: PairIndex;
    admissions: PairIndex;
    decodeBytes: Id<Binding> | null;
    byteIndex: Id<Binding> | null;
    bytePlace: Id<Binding> | null;
    textSuffix: Id<Binding> | null;
    textRange: Id<Binding> | null;
    descriptors: IdList<TypeRow>;
    /** [lld] Structural initializer requests made by this module, before Descriptors.collect. */

    constructor(program: Program, layout: Layout, names: OutputNames, module: ModuleId | string, test: boolean) {
        design();
    }

    /** [lld] Use the same name for a class parameter in its declaration and when
     * selecting that parameter from a value to project a nested origin. */
    parameterName(index: uint32, name: string | null): string {
        design();
    }

    /** [lld] Give the following items the source offset of the declaration, or the final position for support without a declaration. */
    parameters(this: mut<Link>, owner: TypeId | null, routine: InstanceId | null): void {
        design();
    }
    /** [lld] The origin of a read loan of a parameter: [origin_key: ImmOrigin = ImmStaticOrigin]. A number has none, so the default counts there. */
    loanOrigin(this: mut<Link>, name: string): Id<Type> {
        design();
    }

    /** [lld] Name an origin in a class argument or the payload of a typed release continuation.
     * Its input and explicit receiver use the same name. Leave the owner's loan slots alone. */
    argumentOrigin(this: mut<Link>, change: boolean): Id<Type> {
        design();
    }
    /** [lld] Declare the writable origin at a given position without taking any parameters of the enclosing routine. */
    writableParameter(this: mut<Link>, index: uint32): Id<TypeParameter> {
        design();
    }
    /** [lld] Allocate a fresh MutOrigin across the entire input list, including slots
     * inside record arguments. Reuse the returned type at every occurrence of the slot. */
    writableOrigin(this: mut<Link>): Id<Type> {
        design();
    }

    /** [lld] Give each constructor input its own mutable origin at a shared position of a recursive object. Reuse it on every spelling of the same input. */
    changeInput(this: mut<Link>, input: uint32, position: uint32): Id<Type> {
        design();
    }
    /** [lld] Associate an input origin with each position that may retain it. Repeated contributions of the same origin to the same position count once. */
    retainChange(this: mut<Link>, input: uint32, position: uint32, value: Id<Type>): void {
        design();
    }
    /** [lld] Whether the current constructor needs a result with explicit origin joins. */
    joinsChanges(): boolean {
        design();
    }
    /** [lld] Join the inputs supplying one result position. A position supplied by only one field keeps its original declaration. */
    joinedChange(this: mut<Link>, position: uint32, declared: Id<Type>): Id<Type> {
        design();
    }

    /** [lld] The parameters of a function that is finished: its types, then the origins of its loans. */
    signature(this: mut<Link>, variables: Run<TypeParameter> | null): Run<TypeParameter> | null {
        design();
    }

    begin(this: mut<Link>, origin: Origin | null): void {
        design();
    }

    /** [lld] Keep the source name of a local as ownership evidence. Give the target spelling to the scope allocator. */
    localName(this: mut<Link>, name: string | null): Id<Binding> {
        design();
    }

    item(this: mut<Link>, item: owned<Item>): void {
        design();
    }

    runtime(this: mut<Link>, needed: RuntimeName): Id<Binding> {
        design();
    }

    calls(value: Id<Expression>, called: RuntimeName): boolean {
        design();
    }

    staticPlace(binding: Id<Binding>): boolean {
        design();
    }

    deviceRoutine(this: mut<Link>, index: uint32): Id<Binding> {
        design();
    }

    host(this: mut<Link>, index: uint32): Id<Binding> {
        design();
    }

    instance(this: mut<Link>, target: InstanceId): Id<Binding> {
        design();
    }
    /** [lld] The function that chooses between the bodies of a routine by the type. */
    chooser(this: mut<Link>, first: InstanceId): Id<Binding> {
        design();
    }

    closure(this: mut<Link>, id: ClosureId): Id<Binding> {
        design();
    }

    environment(this: mut<Link>, id: ClosureId): Id<Binding> {
        design();
    }

    frame(this: mut<Link>, body: uint32): Id<Binding> {
        design();
    }

    frameAt(this: mut<Link>, position: uint32): Id<Binding> {
        design();
    }

    constant(this: mut<Link>, id: ModuleConstantId): Id<Binding> {
        design();
    }

    knownValue(id: ConstantId): Id<Binding> | null {
        design();
    }

    value(this: mut<Link>, id: ConstantId): Id<Binding> {
        design();
    }

    /** [lld] Use the text of Program.importName in the importing module and reserve explicit renames before ordinary imports. The source of a re-export and any local rename are independent. Keep one binding per native definition. Runtime helpers have no declaration. */
    namedLibrary(this: mut<Link>, module: string, name: string, declaration: Origin | TypeId | null): Id<Binding> {
        design();
    }

    library(this: mut<Link>, module: string, name: string): Id<Binding> {
        design();
    }

    common(this: mut<Link>, name: string): Id<Binding> {
        design();
    }

    companion(this: mut<Link>, type: TypeId, name: string): Id<Binding> {
        design();
    }

    nativeRecord(this: mut<Link>, type: TypeId): Id<Binding> {
        design();
    }

    struct(this: mut<Link>, target: TypeId): Id<Binding> {
        design();
    }

    typeOf1(this: mut<Link>, name: TypeName, first: Id<Type>): Id<Type> {
        design();
    }

    typeOf2(this: mut<Link>, name: TypeName, first: Id<Type>, second: Id<Type>): Id<Type> {
        design();
    }

    plain(this: mut<Link>, name: owned<TypeName>): Id<Type> {
        design();
    }

    knownType(id: TypeId, form: uint32): Id<Type> | null {
        design();
    }

    setType(this: mut<Link>, id: TypeId, form: uint32, type: Id<Type>): void {
        design();
    }

    runtimeType(this: mut<Link>, name: RuntimeName): Id<Type> {
        design();
    }

    place(this: mut<Link>, origin: SourceSite): Id<Expression> {
        design();
    }

    /** [lld] Put imports first. Apply the stable source order to all declaration groups without changing reference identities. */
    finish(this: mut<Link>): void {
        design();
    }
}
