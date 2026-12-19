import type { CheckedSourceProgram, Compilation } from "@tsoniclang/tsts";

const diagnosticError = 1;

type Diagnostics = Pick<CheckedSourceProgram, "diagnostics" | "extensionDiagnostics">;

export type CheckedSource = Diagnostics & Pick<CheckedSourceProgram,
    | "ast"
    | "sourceFiles"
    | "getSourceFile"
    | "containsSourceFile"
    | "getSourceFileQueries"
    | "getCheckedModulePackage"
    | "resolveModuleSourceFile"
>;

export type SourceOutcome =
    | { readonly kind: "accepted"; readonly program: CheckedSource }
    | (Diagnostics & { readonly kind: "rejected" })
    | (Diagnostics & { readonly kind: "checking-disabled" });

export function sourceOutcome(result: Compilation): SourceOutcome {
    if (result.kind === "invalid-config") {
        return { kind: "rejected", diagnostics: result.diagnostics, extensionDiagnostics: result.extensionDiagnostics };
    }
    const checked = result.program;
    const { diagnostics, extensionDiagnostics } = checked;
    if (diagnostics.some(issue => issue.category === diagnosticError)
        || extensionDiagnostics.some(issue => issue.category === "error")) {
        return { kind: "rejected", diagnostics, extensionDiagnostics };
    }

    if (!checked.checkingEnabled) {
        return { kind: "checking-disabled", diagnostics, extensionDiagnostics };
    }
    return { kind: "accepted", program: checked };
}
