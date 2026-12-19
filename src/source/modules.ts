import type { SourceSemanticsExportDeclaration, SourceSemanticsModule } from "@tsoniclang/tsts";
import type { AttributeDeclaration } from "../attributes/declarations.js";
import type { FixedArrayDeclaration } from "../fixed-arrays/declarations.js";
import type { BindingDeclaration, LayoutDeclaration, MeasurementDeclaration } from "../memory/declarations.js";
import type { OwnershipDeclaration } from "../ownership/declarations.js";
import type { PointerCallDeclaration, PointerTypeDeclaration, RawIdentityDeclaration } from "../pointers/declarations.js";
import type { PrimitiveDeclaration } from "../primitives/declarations.js";
import type { ReferenceDeclaration } from "../references/declarations.js";
import type { StringDeclaration } from "../strings/declarations.js";
import type { ValueDeclaration } from "../values/declarations.js";
import type { SourceLibrary } from "./declarations.js";

type Capability<Declaration extends SourceSemanticsExportDeclaration> =
    Declaration extends PrimitiveDeclaration ? "primitive" : Declaration["kind"];

type ModuleInput<Declaration extends SourceSemanticsExportDeclaration> =
    Omit<SourceSemanticsModule, "exports" | "capabilities"> & {
        readonly capabilities?: readonly Capability<Declaration>[];
        readonly exports: readonly Declaration[];
    };

export type TypesInput = ModuleInput<PrimitiveDeclaration | PointerTypeDeclaration | FixedArrayDeclaration>;
export type LanguageInput = ModuleInput<
    | ValueDeclaration | ReferenceDeclaration | OwnershipDeclaration | AttributeDeclaration
    | PointerCallDeclaration | RawIdentityDeclaration
    | LayoutDeclaration | BindingDeclaration | MeasurementDeclaration
>;
export type StringInput = ModuleInput<StringDeclaration>;
type Candidate = TypesInput | LanguageInput | StringInput;

type ModuleResult =
    | { readonly kind: "ready"; readonly modules: readonly SourceSemanticsModule[] }
    | { readonly kind: "overlap"; readonly first: number; readonly second: number }
    | { readonly kind: "duplicate"; readonly index: number; readonly namespace: "type" | "value"; readonly name: string };

function compatible(first: string | undefined, second: string | undefined): boolean {
    return first === undefined || second === undefined || first === second;
}

export function prepareSourceModules(inputs: readonly Candidate[], libraries: readonly SourceLibrary[]): ModuleResult {
    for (const [index, candidate] of inputs.entries()) {
        for (let prior = 0; prior < index; prior++) {
            const previous = inputs[prior];
            if (!previous || previous.moduleSpecifier !== candidate.moduleSpecifier) continue;
            const fileOverlap = compatible(previous.packageName, candidate.packageName)
                && compatible(previous.packageVersion, candidate.packageVersion);
            const providerOverlap = previous.packageVersion === undefined && candidate.packageVersion === undefined
                && libraries.some(library => library.moduleSpecifier === candidate.moduleSpecifier);
            if (fileOverlap || providerOverlap) {
                return { kind: "overlap", first: prior, second: index };
            }
        }
        const types = new Set<string>();
        const values = new Set<string>();
        for (const declaration of candidate.exports) {
            const namespace = declaration.kind === "call-marker" ? "value" : "type";
            const names = namespace === "value" ? values : types;
            const name = declaration.exportName;
            if (names.has(name)) return { kind: "duplicate", index, namespace, name };
            names.add(name);
        }
    }
    return { kind: "ready", modules: inputs };
}
