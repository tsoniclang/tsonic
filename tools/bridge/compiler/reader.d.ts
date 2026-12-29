export interface Part {
    readonly name: string;
    readonly type: number;
    readonly mode: "read" | "owned" | "mut";
    readonly restricted: boolean;
}
export interface Shape {
    readonly id: number;
    readonly family: string;
    readonly label: string;
    readonly open: boolean;
    readonly implicit: boolean;
    readonly parts: readonly Part[];
    readonly extent: number | null;
}
export interface Operation {
    readonly module: string;
    readonly instance: string;
    readonly name: string;
    readonly source: number;
    readonly body: number;
    readonly fails: boolean;
    readonly receiver: boolean;
    readonly inputs: readonly Part[];
    readonly result: Part;
}
export function checkedOperations(program: Program): readonly Operation[];
export function checkedShape(program: Program, index: number): Shape;

export interface NamedShape {
    readonly module: string;
    readonly instance: string;
    readonly name: string;
    readonly type: number;
}
export function checkedAliases(program: Program): readonly NamedShape[];

export interface CheckedRole {
    readonly key: string;
    readonly inputs: readonly number[];
    readonly result: number;
}
export function checkedRoles(program: Program): readonly CheckedRole[];
