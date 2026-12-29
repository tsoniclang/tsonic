import { emitWarning, onBeforeExit, onUnhandledRejection, onUncaughtException, onWarning, WarningOptions, WriteStream } from "node:process";

export function main(): void {
    const uncaught = onUncaughtException((message: string, code: string): void => {});
    const rejection = onUnhandledRejection((message: string): void => {});
    if (uncaught.isClosed() || rejection.isClosed()) throw new Error("subscription");
    uncaught.close();
    rejection.close();
    if (!uncaught.isClosed() || !rejection.isClosed()) throw new Error("unsubscribe");
    const notice = onWarning((warning: Error, kind: string, code: string | null, detail: string | null): void => {
        if (warning.message === "warning one") {
            onWarning((later: Error, name: string, key: string | null, info: string | null): void => {
                new WriteStream(false).write("later " + later.message + "\n");
            });
        }
        if (warning.message === "warning six") {
            if (kind !== "Error" || code !== null || detail !== null) throw new Error("Error options");
        }
        if (kind === "GammaWarning") {
            if (warning.message !== "warning four" || (code ?? "") !== "GAMMA_CODE" || (detail ?? "") !== "Gamma detail") {
                throw new Error("warning details");
            }
        }
    });
    const before = onBeforeExit((code: int32): void => {
        if (code !== 0) throw new Error("before exit");
    });
    if (notice.isClosed() || before.isClosed()) throw new Error("notification");
    emitWarning("warning one");
    emitWarning("warning two", "AlphaWarning");
    emitWarning("warning three", "BetaWarning", "BETA_CODE");

    let gamma = new WarningOptions();
    gamma.type = "GammaWarning";
    gamma.code = "GAMMA_CODE";
    gamma.detail = "Gamma detail";
    emitWarning("warning four", gamma);

    const plainError = new Error("warning five");
    if (plainError.message !== "warning five") throw new Error("plain Error message mismatch");
    emitWarning(plainError);

    let errorOptions = new WarningOptions();
    errorOptions.type = "GammaWarning";
    errorOptions.code = "ERROR_CODE";
    errorOptions.detail = "Error detail";
    const optionError = new Error("warning six");
    if (optionError.message !== "warning six") throw new Error("option Error message mismatch");
    emitWarning(optionError, errorOptions);

    new WriteStream(false).write("process-warnings-ok\n");
}
