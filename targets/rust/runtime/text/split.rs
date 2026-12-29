#![forbid(unsafe_code)]

use crate::{Failure, Text, fault, list, needle::Needle};

pub fn split(text: &Text, separator: impl Needle, site: &'static str) -> Result<Vec<Text>, Failure> {
    if separator.byte_len() == 0 { return Err(fault::emptyseparator(site)); }
    let mut parts = Vec::new();
    let mut first = 0;
    for (at, matched) in separator.occurrences(text) {
        list::add(&mut parts, text.part(first..at));
        first = at + matched.len();
    }
    list::add(&mut parts, text.part(first..text.len()));
    Ok(parts)
}

pub use crate::text::separated as join;

pub fn replace_all(text: &Text, needle: impl Needle, replacement: &Text, site: &'static str) -> Result<Text, Failure> {
    if needle.byte_len() == 0 { return Err(fault::emptyseparator(site)); }
    let mut result = String::new();
    let mut first = 0;
    for (index, matched) in needle.occurrences(text) {
        result.push_str(&text[first..index]);
        result.push_str(replacement);
        first = index + matched.len();
    }
    if first == 0 { return Ok(text.clone()); }
    result.push_str(&text[first..]);
    Ok(Text::from(result))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edges_and_literal_replacement() {
        let comma = Text::literal(",");
        let value = Text::literal(",a,,");
        let parts = split(&value, &comma, "p").unwrap();
        assert_eq!(parts.len(), 4);
        assert_eq!(join(&parts, &comma), value);
        assert_eq!(join(&[] as &[Text], &comma).as_str(), "");
        let mut single = join(&parts[1..2], &comma);
        single.extend("!");
        assert_eq!(parts[1].as_str(), "a");
        assert_eq!(join(&parts, &Text::literal("π")).as_str(), "πaππ");
        let result = replace_all(&value, &comma, &Text::literal("$,"), "p").unwrap();
        assert_eq!(result.as_str(), "$,a$,$,");
        assert!(split(&value, &Text::literal(""), "p").is_err());
    }
}
