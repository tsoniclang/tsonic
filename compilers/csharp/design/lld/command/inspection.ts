/** [lld]
 * Owns: The report about the C# sources of the projects, from the store or from the inspector on a miss.
 * Excludes: What the report says, and the form of an entry.
 */

import { design } from "../design.js";

/**
 * What the inspector says about a request. The request has the evaluated projects and names all files that the inspector
 * reads. The files are its inputs, with the compiler that the inspector uses. Fails with the errors in the sources.
 */
export function sourceReport(project: string, tools: string, tool: string, request: string, files: string[]): string[] {
    design();
}
