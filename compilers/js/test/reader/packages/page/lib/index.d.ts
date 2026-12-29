import type { Token } from "texts" with { "resolution-mode": "import" };
declare namespace Page {
    interface Options { html?: boolean | undefined; highlight?: ((text: string, language: string) => string) | null | undefined }
    type Plugin = (page: Page) => void;
    type PluginWithOptions<T = any> = (page: Page, options?: T) => void;
    interface Rules { readonly names: string[] }
}
interface PageConstructor {
    new (): Page;
    new (mode: "plain" | "full", options?: Page.Options): Page;
    new (options: Page.Options): Page;
    (): Page;
    (mode: "plain" | "full", options?: Page.Options): Page;
    (options: Page.Options): Page;
}
interface Page {
    readonly rules: Page.Rules;
    render(source: string, env?: any): string;
    parse(source: string): Token[];
    use(plugin: Page.Plugin): this;
    use<T = any>(plugin: Page.PluginWithOptions<T>, options?: T): this;
}
declare const Page: PageConstructor;
export = Page;
