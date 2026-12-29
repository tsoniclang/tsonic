export function f(flag:boolean):boolean {
        let x=flag
        { const x='inner'; x; { const flag=x; flag; } }
        { const flag=x; {return flag;} }
        x=false
    }export function main(): void {}