// Handle zero denotes an absent field. Other handles are one-based preorder positions.
export class Json {
    private readonly data: string[];
    private readonly base: uint32;
    private readonly ends: uint32[];
    readonly root: uint32;

    constructor(data: owned<string[]>, base: uint32) {
        let ends: uint32[] = [0];
        for (let i = base; i < data.len(); i += 4) {
            if (data.len() - i < 4) {
                throw new Error("Incomplete JSON row");
            }
            const end = parseUint32(data[i + 3]);
            if (end === null || end < ends.len()) {
                throw new Error("Invalid JSON extent");
            }
            ends.push(end + 1);
        }
        this.root = ends.len() > 1 ? 1 : 0;
        this.data = move(data);
        this.base = base;
        this.ends = move(ends);
    }

    key(id: uint32): string {
        return id === 0 ? "" : this.data[this.base + (id - 1) * 4];
    }
    text(id: uint32): string {
        return id === 0 ? "" : this.data[this.base + (id - 1) * 4 + 1];
    }
    kind(id: uint32): string {
        return id === 0 ? "" : this.data[this.base + (id - 1) * 4 + 2];
    }
    first(id: uint32): uint32 {
        return id !== 0 && id + 1 < this.ends[id] ? id + 1 : 0;
    }
    next(id: uint32, child: uint32): uint32 {
        const index = this.ends[child];
        return index < this.ends[id] ? index : 0;
    }
    get(id: uint32, name: string): uint32 {
        for (let child = this.first(id); child !== 0; child = this.next(id, child)) {
            if (this.key(child) === name) {
                return child;
            }
        }
        return 0;
    }
    field(id: uint32, name: string): string {
        return this.text(this.get(id, name));
    }
    children(id: uint32): uint32[] {
        let result: uint32[] = [];
        for (let child = this.first(id); child !== 0; child = this.next(id, child)) {
            result.push(child);
        }
        return move(result);
    }
}
