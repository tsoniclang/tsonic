import type { CheckedSource, CheckResult, SourceProject } from "@tsonic/host";

type ExpectFalse<Condition extends false> = Condition;
type Config = Extract<SourceProject, { mode: "config" }>;
type Roots = Extract<SourceProject, { mode: "roots" }>;
type NotAccepted = Exclude<CheckResult, { kind: "accepted" }>;
type VariantKeys<Variant> = Variant extends object ? keyof Variant : never;

export type PublicContract = [
    ExpectFalse<Omit<Roots, "rootFiles"> extends SourceProject ? true : false>,
    ExpectFalse<Omit<Config, "configFileName"> extends SourceProject ? true : false>,
    ExpectFalse<(Omit<Roots, "configFileName"> & { configFileName: string }) extends SourceProject ? true : false>,
    ExpectFalse<(Omit<Config, "rootFiles"> & { rootFiles: string[] }) extends SourceProject ? true : false>,
    ExpectFalse<(Omit<Config, "compilerOptions"> & { compilerOptions: {} }) extends SourceProject ? true : false>,
    ExpectFalse<(Omit<Roots, "compilerOptions"> & { compilerOptions: {} }) extends SourceProject ? true : false>,
    ExpectFalse<"checkProject" extends keyof typeof import("@tsonic/host") ? true : false>,
    ExpectFalse<"program" extends keyof CheckedSource ? true : false>,
    ExpectFalse<"sourceFacts" extends keyof CheckedSource ? true : false>,
    ExpectFalse<"extensionHostOptions" extends keyof SourceProject ? true : false>,
    ExpectFalse<"extensions" extends keyof SourceProject ? true : false>,
    ExpectFalse<"program" extends VariantKeys<NotAccepted> ? true : false>,
];
