/** [lld]
 * What an open term of the caller takes to supply a requirement, by the table at the end of
 * design/hld/01d-generic-answers.md. The form says which struct or bound the writer prints:
 *   plain: the parameter itself, by its bound;
 *   policy: the policy parameter of the same parameter;
 *   runtime: StoredItems or MaybeItems over the parts;
 *   applied: the one policy struct of a generic class or form, with the policies of its parts;
 *   number: the generic struct that computes a term from the structs of its parameters;
 *   way: the way of a returned loan. Heads.arguments says for each call which one;
 *   body: the struct that names one body of a function with several;
 *   calls: the list of a function type.
 * With `grows` a number becomes an ordinary input and has no part.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Need, Subject } from "@program/targets/needs/need";
import type { Supply, Terms } from "@program/targets/needs/carry";

export const formPlain: uint32 = 0;
export const formPolicy: uint32 = 1;
export const formRuntime: uint32 = 2;
export const formApplied: uint32 = 3;
export const formNumber: uint32 = 4;
export const formWay: uint32 = 5;
export const formBody: uint32 = 6;
export const formCalls: uint32 = 7;
export const formInput: uint32 = 8;

export function suppliesOf(program: Program, need: Need, subject: Subject, terms: Terms, grows: boolean): Supply {
    design();
}
