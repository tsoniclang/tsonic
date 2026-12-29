import { replace } from "../ownership";
export class CopyLinks {
    readonly follow: boolean;
    readonly verbatim: boolean;

    constructor(follow: boolean, verbatim: boolean) {
        this.follow = follow;
        this.verbatim = verbatim;
    }
}

export class CopyPolicy {
    readonly recursive: boolean;
    readonly force: boolean;
    readonly errorOnExist: boolean;
    readonly timestamps: boolean;
    readonly links: CopyLinks;

    constructor(
        recursive: boolean,
        force: boolean,
        errorOnExist: boolean,
        timestamps: boolean,
        links: owned<CopyLinks>,
    ) {
        this.recursive = recursive;
        this.force = force;
        this.errorOnExist = errorOnExist;
        this.timestamps = timestamps;
        this.links = move(links);
    }
}

export class DirectoryPage {
    private names: string[];
    private kinds: uint8[];

    constructor(names: owned<string[]>, kinds: owned<uint8[]>) {
        if (names.len() !== kinds.len()) {
            throw new Error("Directory names and kinds have different counts");
        }
        this.names = move(names);
        this.kinds = move(kinds);
    }

    takeNames(this: mut<DirectoryPage>): string[] {
        return replace(this.names, []);
    }
    takeKinds(this: mut<DirectoryPage>): uint8[] {
        return replace(this.kinds, []);
    }
}
