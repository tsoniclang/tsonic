

    async function later():Task<int32> { return 1; }
    class Item { @drop drop(this:mut<Item>):void { const x=await later(); } }export function main(): void {}