import { Backtrace } from "std::backtrace";

export function stack(): string {
    return Backtrace.force_capture().to_string();
}
