import { design } from "../design.js";
import { DocFunction, DocStruct } from "./document";
import { Omission } from "./forms";
import { Overload } from "./overloads";

export class SourceHandle implements Copy {
    readonly argumentsText: string;
    readonly count: uint32;
    readonly identity: boolean;

    constructor(argumentsText: string, count: uint32, identity: boolean) {
        design();
    }
}

export function sourceHandle(row: DocStruct): SourceHandle | null {
    design();
}

export function sourceMember(row: DocStruct, handle: SourceHandle, method: DocFunction): Overload | Omission {
    design();
}
