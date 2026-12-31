export type Inspection = Handle<"Inspection">;
export type File = Handle<"File">;
export type Node = Handle<"Node">;
export type NameUse = Handle<"NameUse">;
export type Declaration = Handle<"Declaration">;
export type Context = Handle<"Context">;
export type Instance = Handle<"Instance">;
export type Type = Handle<"Type">;
export type Signature = Handle<"Signature">;
export type Read<T> =
    | { readonly kind: "Value"; readonly value: T }
    | { readonly kind: "Unavailable"; readonly stage: string; readonly value?: never }
    | { readonly kind: "InvalidQuery"; readonly value?: never };
export type Rows<T> = Omit<ReadonlyArray<T>, "at"> & { at(index: number): Read<T>; count(): number };
export type InspectionSite = SiteRow & { readonly file: File | null };
export type OutcomeRow = Readonly<
    | { kind: "Parsed" | "Checked" | "Rejected" }
    | { kind: "InputIssue"; issue: IssueRow }
    | { kind: "Limit"; limit: LimitRow }
>;
export type FileRow = Readonly<{
    instance: string;
    module: string;
    logical: string;
    path: string;
    kind: string;
    length: number;
    complete: boolean;
}>;
export type FindingRow = DiagnosticRow & { readonly message: string; readonly site: InspectionSite };
export type TokenRow = Readonly<{ kind: string; lineBefore: boolean; site: InspectionSite }>;
export type NodeRow = Readonly<{
    kind: string;
    value: string | null;
    site: InspectionSite;
    flags: Rows<string>;
    complete: boolean;
}>;
export type ChildRow = Readonly<{ role: string; ordinal: number; node: Node }>;
export type NameRow = Readonly<{ spelling: string; role: string; space: string; node: Node; site: InspectionSite }>;
export type DeclarationRow = Readonly<{
    kind: string;
    name: string | null;
    site: InspectionSite;
    node: Node;
    parent: Declaration | null;
    access: "public" | "private";
    type: Type | null;
    signatures: Rows<Signature>;
}>;
export type ContextRow = Readonly<{
    declaration: Declaration;
    specialized: boolean;
    instance: Instance | null;
    receiver: Type | null;
    actuals: Rows<Type>;
}>;
export type ConditionRow = Readonly<{
    name: string;
    inputs: Rows<Type>;
}>;
export type TypeRow = Readonly<{
    kind: string;
    declaration: Declaration | null;
    head: Type | null;
    base: Type | null;
    conditions: Rows<ConditionRow>;
    parts: Rows<Type>;
    signature: Signature | null;
}>;
export type MemberRow = Readonly<{
    name: string;
    kind: string;
    access: "public" | "private";
    declaration: Declaration | null;
    type: Type | null;
    signatures: Rows<Signature>;
}>;
export type CallRow = Readonly<{
    instance: Instance | null;
    dispatch: string;
    declaration: Declaration | null;
    signature: Signature;
    receiver: Type | null;
    actuals: Rows<Type>;
}>;
export type OriginRow = Readonly<{
    input: number | null;
    carried: boolean;
    depth: number | null;
    access: string;
    extent: string;
    stored: number | null;
    path: Rows<number>;
}>;
export type SignatureRow = Readonly<{
    declaration: Declaration | null;
    receiver: string | null;
    parameters: Rows<Readonly<{ node: Node; name: string | null; bounds: Rows<Node> }>>;
    inputs: Rows<Readonly<{ node: Node | null; name: string | null; type: Type; mode: string; rest: boolean }>>;
    result: Type;
    resultAccess: string;
    origins: Rows<OriginRow>;
}>;
export function createInspectionProject(application: boolean): SourceProject;
export function parseFile(path: string, bytes: Uint8Array): Inspection;
export function inspectProject(project: SourceProject): Inspection;
export function outcome(view: Inspection): OutcomeRow;
export function files(view: Inspection): Rows<File>;
export function fileInfo(view: Inspection, file: File): Read<FileRow>;
export function sourceText(view: Inspection, file: File, start: number, end: number): Read<string>;
export function tokens(view: Inspection, file: File): Read<Rows<TokenRow>>;
export function rootNode(view: Inspection, file: File): Read<Node | null>;
export function nodeInfo(view: Inspection, node: Node): Read<NodeRow>;
export function children(view: Inspection, node: Node): Read<Rows<ChildRow>>;
export function findings(view: Inspection): Rows<FindingRow>;
export function names(view: Inspection, node: Node): Read<Rows<NameUse>>;
export function nameInfo(view: Inspection, use: NameUse): Read<NameRow>;
export function declaration(view: Inspection, use: NameUse): Read<Declaration | null>;
export function declarationInfo(view: Inspection, item: Declaration): Read<DeclarationRow>;
export function references(view: Inspection, item: Declaration): Read<Rows<NameUse>>;
export function contexts(view: Inspection, node: Node): Read<Rows<Context>>;
export function contextInfo(view: Inspection, context: Context): Read<ContextRow>;
export function expressionType(view: Inspection, node: Node, context: Context): Read<Type | null>;
export function typeInfo(view: Inspection, type: Type): Read<TypeRow>;
export function members(view: Inspection, type: Type): Read<Rows<MemberRow>>;
export function callInfo(view: Inspection, node: Node, context: Context): Read<CallRow | null>;
export function signatureInfo(view: Inspection, signature: Signature): Read<SignatureRow>;
export function printType(view: Inspection, type: Type): Read<string>;
export function printSignature(view: Inspection, signature: Signature): Read<string>;
