# Design

**The screenshots are the interface.** They are already colourful, so the app adds almost no colour of its own.

| Decision | Why |
| --- | --- |
| Edge-to-edge wall, no borders or boxes | More of what people came to see. The large heading says when you are, so the grid needs no dividers |
| Every screenshot has a colour, worked out when it is read | Tiles are never blank while loading, and opening one lights the whole screen in its colour |
| Search dims a result to its own colour except the words that matched | A phone screen shrunk to a thumbnail is unreadable. This shows the answer |
| Yellow means "this is what you searched for" | It is used for nothing else, apart from stars |
| One floating bar at the bottom | Within reach of a thumb. Search expands in place, so results are never a screen away |
| Private screenshots are a colour and a lock, not a blur | Safer, because the picture is not loaded, and cheaper to draw |
| Host Grotesk | Tight and plain at large sizes, clear at small ones |
| One spring for everything that moves | The app feels like a single material |

## Speed rules

- Nothing on the wall depends on React state that changes while scrolling. The heading listens on its own.
- Tiles are memoised and their handlers never change, so selecting one redraws one.
- Pictures are never resized while moving. They are scaled and clipped, so nothing is decoded twice.
- No live blur on Android. It costs mid-range phones their frame rate for little gain.
- Everything about a screenshot is worked out once, when it is read, and stored.
- Search is one SQL statement, so only finished results cross from native code to JavaScript.
