type reference = boolean;
@reference class Link {}
function same(a: Link, b: Link): reference { return a === b; }
export function run(): boolean {
    const link = new Link();
    const alias: borrow<Link> = link;
    return same(alias, link) && !same(link, new Link());
}