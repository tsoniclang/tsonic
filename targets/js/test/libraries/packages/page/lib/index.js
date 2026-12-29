function Page(mode, options) {
    if (!(this instanceof Page)) return new Page(mode, options);
    this.options = (typeof mode === "string" ? options : mode) ?? {};
    this.plain = mode === "plain";
    this.rules = { names: ["code"] };
}
Page.prototype.render = function (source) {
    const inner = this.options.html ? source : source.replaceAll("<", "&lt;");
    const text = this.options.highlight ? this.options.highlight(inner, "text") : inner;
    return this.plain ? text : "<p>" + text + "</p>";
};
Page.prototype.parse = source => [{ kind: "word", text: source }];
Page.prototype.use = function (plugin, options) { plugin(this, options); return this; };
module.exports = Page;
