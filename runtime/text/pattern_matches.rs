use crate::{
    Text,
    pattern::{Match, RegExp, after},
    sequence::{Sequence, sequence},
};

pub fn matches(pattern: &RegExp, text: &Text) -> Sequence<Match> {
    let pattern = pattern.clone();
    let text = text.clone();
    // Both inputs are owned and the only suspension is the item handoff.
    unsafe {
        sequence(move |items| async move {
            items.check()?;
            let mut cursor = 0;
            while let Some(found) = pattern.find(&text, cursor) {
                let next = after(&text, &found.span());
                items.give(found).await?;
                let Some(byte) = next else { break };
                cursor = byte;
            }
            Ok(())
        })
    }
}
