declare function nativeReport(text: string): void;

export function reportError(error: owned<Error>): void {
    nativeReport(error.message);
}
