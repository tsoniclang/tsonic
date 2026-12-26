use crate::{Failure, Text, fault, list};

pub fn split(text: &Text, separator: &Text, site: &'static str) -> Result<Vec<Text>, Failure> {
    if separator.is_empty() { return Err(fault::emptyseparator(site)); }
    let mut parts = Vec::new();
    for part in text.split(separator.as_str()) { list::add(&mut parts, Text::from(part)); }
    Ok(parts)
}

pub fn join(parts: &[Text], separator: &Text) -> Text {
    let mut result = Text::literal("");
    for (i, part) in parts.iter().enumerate() {
        if i != 0 { result.extend(separator); }
        result.extend(part);
    }
    result
}

pub fn replace_all(text: &Text, needle: &Text, replacement: &Text, site: &'static str) -> Result<Text, Failure> {
    if needle.is_empty() { return Err(fault::emptyseparator(site)); }
    let mut result = Text::literal("");
    let mut first = 0;
    for (index, matched) in text.match_indices(needle.as_str()) {
        result.extend(&text[first..index]);
        result.extend(replacement);
        first = index + matched.len();
    }
    if first == 0 { return Ok(text.clone()); }
    result.extend(&text[first..]);
    Ok(result)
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
        let result = replace_all(&value, &comma, &Text::literal("$,"), "p").unwrap();
        assert_eq!(result.as_str(), "$,a$,$,");
        assert!(split(&value, &Text::literal(""), "p").is_err());
    }
}
