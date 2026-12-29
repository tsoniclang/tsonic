import {
    faultOrder,
    faultBounds,
    faultConversionRange,
    faultOverflow,
    faultShiftRange,
    faultZeroDivisor,
} from "@types/domains/operators";
import { CSharpFile } from "./files.js";

// These are the shared fault texts. The names are private to the native runtime.
export function messages(): CSharpFile {
    return new CSharpFile(
        "generated/Messages.cs",
        `namespace Tsonic.Runtime;
internal static class Messages
{
    internal const string Bounds = "${faultBounds.text}";
    internal const string Order = "${faultOrder.text}";
    internal const string Overflow = "${faultOverflow.text}";
    internal const string ZeroDivisor = "${faultZeroDivisor.text}";
    internal const string ShiftRange = "${faultShiftRange.text}";
    internal const string ConversionRange = "${faultConversionRange.text}";
}
`,
    );
}
