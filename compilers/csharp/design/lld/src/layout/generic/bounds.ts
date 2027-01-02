import { design } from "../../design.js";
import { NativeParameter } from "../scopes.js";
import type { Shapes } from "../size.js";
import type { GenericForm } from "./classes.js";
import type { BoundArgument } from "./contracts.js";

/** [lld] where RItems : struct, Items<R>, TakeItems<R, K, V, VItems>. The arguments come from Policies.passed. */
export function constraints(shapes: Shapes, names: NativeParameter[], own: NativeParameter[]): string {
    design();
}

export function formConstraints(shapes: Shapes, form: GenericForm): string {
    design();
}

export function memberBound(
    shapes: Shapes,
    names: NativeParameter[],
    own: string,
    member: uint32,
    passed: BoundArgument[] | null,
): string {
    design();
}

export function memberParameters(
    shapes: Shapes,
    names: NativeParameter[],
    member: uint32,
    passed: BoundArgument[],
): NativeParameter[] {
    design();
}

export function boundNames(rows: NativeParameter[]): string[] {
    design();
}
