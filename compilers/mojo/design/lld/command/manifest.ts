import { design } from "../design.js";
import { MojoManifest } from "../src/project/manifest";
import { PackageIdentity } from "../reader/describe";

export function manifestText(
    manifest: MojoManifest,
    program: string,
    mojo: string,
    packages: Slice<PackageIdentity>,
): string {
    design();
}
