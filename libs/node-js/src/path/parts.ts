export class ParsedPath {
    readonly root: string;
    readonly dir: string;
    readonly base: string;
    readonly ext: string;
    readonly name: string;

    constructor(root: string, dir: string, base: string, ext: string, name: string) {
        this.root = root;
        this.dir = dir;
        this.base = base;
        this.ext = ext;
        this.name = name;
    }
}
