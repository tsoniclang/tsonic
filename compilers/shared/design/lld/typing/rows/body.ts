/** [lld]
 * Owns: Body arenas, lists, parameters and locals
 * Excludes: Program storage
 * Rewind the direct input positions along with the expressions of a discarded trial.
 */

import { design } from "../../design.js";
import { Arena } from "../../base/identity/arena.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { BuiltIn } from "../../types/builtins/operations.js";
import type { Quotes } from "../../types/rows/type-rows.js";
import { Quotations } from "../../types/formation/quotations.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import {
    type Arrival,
    ArrayValue,
    ArrowValue,
    type CapturedPlace,
    DirectCall,
    type ExpressionId,
    type Meaning,
    Joining,
    type Lesson,
    ListValue,
    type RecordPart,
    type RecordSource,
    RecordValue,
    ResourceCall,
    TypedExpression,
    ValueCall,
} from "./expressions.js";
import { type SharedMember, SharedName, type SourceField } from "./field-rows.js";
import { Known } from "./known.js";
import { Locals } from "./locals.js";
import { Places } from "./paths.js";
import { type Action, type CaseArm, Sequence, type StatementId, TypedStatement } from "./statements.js";
import type { Returned, Way } from "./returned.js";
import type { DirectInput, Requirement, Selected } from "./targets.js";

export class Boundary implements ImplicitlyCopyable {
    readonly locals: uint32;
    readonly declarations: uint32;
    readonly expressions: uint32;
    readonly statements: uint32;
    /** [lld] Arm lists committed before the speculative suffix. */
    readonly switches: uint32;
    readonly arguments: uint32;
    readonly actions: uint32;
    readonly known: uint32;
    readonly arrows: uint32;
    readonly captures: uint32;
    readonly requirements: uint32;
    readonly parts: uint32;
    readonly fields: uint32;
    readonly members: uint32;
    readonly lessons: uint32;
    readonly ways: uint32;
    readonly directInputs: uint32;
    readonly positions: uint32;
    readonly quotations: uint32;

    constructor(rows: TypedRows, inputs: uint32, actions: uint32, captures: uint32) {
        design();
    }
}

export class TypedRows {
    places: Places;
    locals: Locals;
    known: Known;
    installations: PairIndex;
    refused: PairIndex;
    arrows: List<TypedBody>;
    requirements: List<Requirement>;
    awaiting: boolean;
    hasRequests: boolean;
    expressions: Arena<TypedExpression>;
    statements: Arena<TypedStatement>;
    /** [lld] The arm lists move with this typing round. They never outlive its ids. */
    switches: Arena<List<CaseArm>>;
    parts: List<RecordPart>;
    fields: List<SourceField>;
    members: List<SharedMember>;
    lessons: List<Lesson>;
    ways: List<Way>;
    directInputs: List<DirectInput>;
    positions: Uint32Vector;
    quotations: Quotations;

    constructor() {
        design();
    }

    /** [lld] Remember the unpublished suffix of every arena, including switch arms. */
    boundary(): Boundary {
        design();
    }

    /** [lld]
     * Drop speculative arm lists with their tests, statements and local ids.
     * Only the committed round can be handed to the body producer.
     */
    rewind(this: mut<TypedRows>, mark: Boundary): void {
        design();
    }

    faulty(): boolean {
        design();
    }

    expression(this: mut<TypedRows>, node: NodeId, type: TypeId, meaning: owned<Meaning>): ExpressionId {
        design();
    }

    share(this: mut<TypedRows>, text: string, members: List<SharedMember>): SharedName {
        design();
    }

    adopt(this: mut<TypedRows>, other: TypedRows, shared: SharedName): SharedName {
        design();
    }

    fail(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }

    replace(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }
    replaces(id: ExpressionId): boolean {
        design();
    }
    renews(id: StatementId): boolean {
        design();
    }

    leak(this: mut<TypedRows>, id: StatementId): void {
        design();
    }
    leaks(id: StatementId): boolean {
        design();
    }
    hold(this: mut<TypedRows>, id: StatementId): void {
        design();
    }
    holds(id: StatementId): boolean {
        design();
    }

    replaceWays(this: mut<TypedRows>, first: uint32, end: uint32): void {
        design();
    }

    abandon(this: mut<TypedRows>, id: StatementId): void {
        design();
    }
    abandons(id: StatementId): boolean {
        design();
    }

    write(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }
    writes(id: ExpressionId): boolean {
        design();
    }
    change(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }
    changes(id: ExpressionId): boolean {
        design();
    }

    /** [lld] Record explicit acknowledgement on the checked resource call or indexed access. */
    acknowledge(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }

    acknowledged(id: ExpressionId): boolean {
        design();
    }

    copy(this: mut<TypedRows>, id: ExpressionId): void {
        design();
    }
    copies(id: ExpressionId): boolean {
        design();
    }

    expressionAt(position: uint32): ExpressionId {
        design();
    }

    arrow(
        this: mut<TypedRows>,
        body: owned<TypedBody>,
        places: List<CapturedPlace>,
        node: NodeId,
        moving: boolean,
    ): ArrowValue {
        design();
    }

    captured(arrow: ArrowValue, position: uint32): borrow<CapturedPlace, this> {
        design();
    }

    valueCall(
        this: mut<TypedRows>,
        callee: ExpressionId,
        inputs: IdList<TypedExpression>,
        mode: PassingMode,
    ): ValueCall {
        design();
    }

    fails(id: ExpressionId): boolean {
        design();
    }

    statement(this: mut<TypedRows>, node: NodeId, action: owned<Action>): StatementId {
        design();
    }

    call(
        this: mut<TypedRows>,
        target: Selected,
        receiver: ExpressionId | null,
        inputs: IdList<TypedExpression>,
        quotes: Quotes | null,
        acknowledged: boolean,
    ): DirectCall {
        design();
    }

    resource(
        this: mut<TypedRows>,
        operation: BuiltIn,
        type: TypeId,
        inputs: IdList<TypedExpression>,
        given: Arrival | null,
    ): ResourceCall {
        design();
    }

    record(this: mut<TypedRows>, given: List<RecordPart>): RecordValue {
        design();
    }

    sourceFields(this: mut<TypedRows>, given: List<SourceField>): uint32 {
        design();
    }

    sourceField(source: RecordSource, position: uint32): borrow<SourceField, this> {
        design();
    }

    part(record: RecordValue, position: uint32): borrow<RecordPart, this> {
        design();
    }

    joining(this: mut<TypedRows>, parts: IdList<TypedExpression>): Joining {
        design();
    }

    array(this: mut<TypedRows>, element: TypeId, inputs: IdList<TypedExpression>, fill: boolean): ArrayValue {
        design();
    }

    list(this: mut<TypedRows>, element: TypeId, parts: IdList<TypedExpression>): ListValue {
        design();
    }

    argument(first: uint32, position: uint32): ExpressionId {
        design();
    }

    sequence(this: mut<TypedRows>, children: IdList<TypedStatement>): Sequence {
        design();
    }

    pattern(this: mut<TypedRows>, children: IdList<TypedStatement>): Sequence {
        design();
    }

    child(sequence: Sequence, position: uint32): StatementId {
        design();
    }
}

export class BodyResult implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly access: PassingMode;
    readonly constructing: boolean;

    constructor(type: TypeId, access: PassingMode, constructing: boolean) {
        design();
    }
}

export class BodyEnd implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly suspension: FunctionModifier | null;
    readonly generator: NodeId | null;

    constructor(reached: boolean, suspension: FunctionModifier | null, generator: NodeId | null) {
        design();
    }
}

export class TypedBody {
    readonly rows: TypedRows;
    readonly root: StatementId;
    readonly result: BodyResult;
    readonly returned: Returned | null;
    readonly fallsThrough: boolean;
    readonly suspension: FunctionModifier | null;
    readonly generator: NodeId | null;

    constructor(
        rows: owned<TypedRows>,
        root: StatementId,
        result: BodyResult,
        returned: owned<Returned | null>,
        end: BodyEnd,
    ) {
        design();
    }
}
