// Owns the URI encode contract cases.
import { encodeURIComponent } from "js:globals";
import { console } from "js:globals";

export function main(): void {
    console.log(`unreserved [${encodeURIComponent("AZaz09-_.!~*'()")}]`);
    console.log(`space [${encodeURIComponent(' ')}]`);
    console.log(`slash [${encodeURIComponent('/')}]`);
    console.log(`percent [${encodeURIComponent('%')}]`);
    console.log(`accented [${encodeURIComponent('café')}]`);
    console.log(`three bytes [${encodeURIComponent('€')}]`);
    console.log(`four bytes [${encodeURIComponent('😃')}]`);
    console.log(`empty [${encodeURIComponent('')}]`);
}
