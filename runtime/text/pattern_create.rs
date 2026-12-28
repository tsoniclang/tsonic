#![forbid(unsafe_code)]

// The staged crate supplies the shared reader. Only its success authorizes
// translation, including the cases rejected by a host's own expression API.
use crate::{Failure, Text, pattern::RegExp};

pub(crate) fn checked(
    text: &Text,
    flags: &Text,
    site: &'static str,
    reader: fn(&Text, &Text) -> Result<Option<Text>, Failure>,
) -> Result<RegExp, Failure> {
    if let Some(reason) = reader(text, flags)? {
        return Err(Failure::new(reason, site));
    }
    Ok(RegExp::from_checked(
        text,
        flags.contains('m'),
        flags.contains('s'),
        flags.contains('i'),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejection_precedes_translation() {
        let result = checked(
            &Text::literal("["),
            &Text::literal(""),
            "input.ts:1:1",
            |_, _| Ok(Some(Text::literal("missing bracket"))),
        );
        let error = result.unwrap_err();
        assert_eq!(error.message(), Text::literal("missing bracket"));
        assert_eq!(error.place(), "input.ts:1:1");
    }
}
