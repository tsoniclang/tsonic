/** [lld]
 * Owns: The declarations and operations supplied by the host
 * Does not: Read a project
 */

import { design } from "../design.js";

type Begin = (source: string, revision: string, types: string, reference: boolean, header: string) => void;
type Forward = (types: string, operations: string, errors: string) => void;
type Parameter = (writes: boolean, retained: boolean) => void;
type Inputs = (parameter: Parameter) => void;
type Operation = (declaration: string, inputs: Inputs, mayFail: boolean) => void;

const mayFail: boolean = true;

export function platform(begin: Begin, operation: Operation, forward: Forward): void {
    design();
}
