const answer=inspect<4>();function inspect<Count extends comptime<uint32>>():uint32 {
        let total:uint32=0;
        {
            {const Count:uint32=1;total+=Count;}
            for(let Count:uint32=1; Count<3; Count+=1){total+=Count;}
            const Count:uint32=2;
            total+=Count;
        }
        return total+Count;
    }export function main(): void {}
export function readAnswer():uint32{return answer;}