use crate::{
    Text, task::Delivery::{Closed, Delivered},
    pattern::{Match, RegExp, after},
    sequence::{Sequence, sequence},
};

pub fn matches(pattern: &RegExp, text: &Text) -> Sequence<Match> {
    let pattern = pattern.clone();
    let text = text.clone();
    // Both inputs are owned and the only suspension is the item handoff.
    unsafe {
        sequence(move |items| async move {
            if let Closed(end) = items.start().await { return Closed(end); }
            let mut cursor = 0;
            while let Some(found) = pattern.find(&text, cursor) {
                let next = after(&text, &found.span());
                if let Closed(end) = items.give(found, |_| Ok(())).await { return Closed(end); }
                let Some(byte) = next else { break };
                cursor = byte;
            }
            Delivered(())
        })
    }
}
