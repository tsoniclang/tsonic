import { CopyOptions, copySettings } from "./options";

declare class CopyLinks {
    constructor(follow: boolean, verbatim: boolean);
}

export declare class CopyPolicy {
    constructor(recursive: boolean, force: boolean, errorOnExist: boolean, timestamps: boolean,
        links: owned<CopyLinks>);
}

export function copyPolicy(options: CopyOptions): CopyPolicy {
    const settings = copySettings(options);
    const links = new CopyLinks(settings.dereference, settings.verbatimSymlinks);
    return new CopyPolicy(settings.recursive, settings.force, settings.errorOnExist,
        settings.preserveTimestamps, move(links));
}
