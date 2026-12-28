import { nativeReport } from "platform:subscriptions/report";
export function reportError(error: owned<Error>): void {
    nativeReport(error.message);
}
