export function main():void {
        const first = (left:int32, right:mut<int32>):int32 => right;
        const second: (left:int32, right:mut<int32>) => int32 = (left,right) => right;
        const nested: (same:int32) => int32 = same => {
            const inner: (same:int32) => int32 = same => same;
            return same;
        };
    }