export type System = "linux" | "macos";
export type Consumer = "csharp" | "mojo";

export interface Resource {
    readonly retire: string;
    readonly closed: { readonly kind: string; readonly code: string; readonly message: string };
}

export interface Settings {
    readonly prefix: string;
    readonly provider: string;
    readonly consumerPackage: string;
    readonly consumers: readonly Consumer[];
    readonly systems: readonly System[];
    readonly resources?: readonly Resource[];
    readonly threads?: Readonly<Record<string, "any" | "program">>;
    readonly sources?: Readonly<Record<string, string>>;
    readonly readers?: Readonly<Record<string, string>>;
    readonly internal?: readonly string[];
    readonly output?: string;
    readonly runtime?: string;
    readonly dependencies?: readonly string[];
}

declare const prepared: unique symbol;
export interface Prepared {
    readonly [prepared]: true;
    readonly project: string;
}

export interface Product {
    readonly directory: string;
    readonly archive: string;
    readonly companion: string;
    readonly exports: number;
}

export type CommandPackage = (destination: string, projection: string) => Promise<void>;
export function stageCommand(commandPackage: CommandPackage, destination: string): Promise<void>;
export function prepareLibrary(producer: string, destination: string, settings: Settings): Prepared;
export function stageSystem(handle: Prepared, messages: string): Product;
export function packLibrary(
    handle: Prepared,
    messages: string,
    otherSystems?: Partial<Record<System, string>>,
): Product;
