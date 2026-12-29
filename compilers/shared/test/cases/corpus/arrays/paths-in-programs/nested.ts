function swap(x:mut<int32>,y:mut<int32>):void { const old=x;x=y;y=old; }
export function run(i:uint32):int32 {
    let matrix:int32[2][2]=[
        [1,2],[3,4]];
    swap(matrix[0][0],matrix[1][0]);
    return matrix[i][0]*10+matrix[i][1];
}