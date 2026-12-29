import { CopyLinks, CopyPolicy } from "common:fs/types";
import { CopyOptions, copySettings } from "./options";

export { CopyPolicy } from "common:fs/types";

export function copyPolicy(options: CopyOptions): CopyPolicy {
    const settings = copySettings(options);
    const links = new CopyLinks(settings.dereference, settings.verbatimSymlinks);
    return new CopyPolicy(
        settings.recursive,
        settings.force,
        settings.errorOnExist,
        settings.preserveTimestamps,
        move(links),
    );
}
