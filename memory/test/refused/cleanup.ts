import { unfilled } from "@tsonic/memory";

class Resource {
    @drop
    release(this: mut<Resource>): void {}
}

export function main(): void {
    const values = unsafe(() => unfilled<Resource>(5));
}
