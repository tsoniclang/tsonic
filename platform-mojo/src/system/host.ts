import { CompilationTarget } from "std.sys.info";

export function linux(): boolean { return CompilationTarget.is_linux(); }
