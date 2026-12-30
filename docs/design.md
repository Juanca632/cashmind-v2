# Design

How CashMind looks, moves and speaks. The code is in `src/features/ui/`: a screen uses those pieces and never writes a color, a font or a duration itself.

## Principles

1. **One answer per screen.** The first thing I see is the number or the action I came for; the rest is smaller.
2. **It says what happened.** Every save, every problem and every empty list has words, and says what to do next.
3. **Color has a meaning, and is never the only sign of it.** There is always a word, a sign or an icon too.
4. **Motion explains.** It shows where something comes from. With the phone's animations removed, nothing moves and nothing is lost.

## Theme

**Settings → Appearance**: like my phone (the default), light or dark. It is saved with the settings and applied before the first screen shows. The calendar, the keyboard and the headers follow it.

`theme.ts` holds both palettes with the same names. Styles are written once with `themed((colors) => ({ … }))`.

| Name                           | Use                                                             |
| ------------------------------ | --------------------------------------------------------------- |
| `background`, `card`           | The screen, and the blocks on it                                |
| `text`, `textMuted`            | What matters, and what goes with it                             |
| `line`, `fieldLine`            | Separations, and the edge of something I can fill in            |
| `primary`, `onPrimary`         | The main button, links and the selected tab                     |
| `expense`, `income`, `savings` | Money that goes out, comes in, or is put aside                  |
| `budget`                       | Budgets, and warnings that are not a mistake                    |
| `danger`                       | Errors, late payments and what deletes                          |
| `…Tint`                        | The soft background of each of the five, for its icon or a note |

The green block of the first screen (`FIXED.hero`) is the same in both themes. It turns red only when "can spend" is below zero.

## Text

Manrope, in three weights. `AppText` has the sizes: `figure`, `title`, `heading`, `section`, `strong`, `amount`, `body`, `label`, `detail`. Text grows with the phone's setting, up to double (the most that Android offers). The big ones stop at one and a half times, and an amount shrinks before it breaks in two lines.

## Pieces

| Piece                                     | Use                                                     |
| ----------------------------------------- | ------------------------------------------------------- |
| `TabBar`                                  | Home, Movements, +, Pockets, Plan                       |
| `TabHeader`, `ScrollScreen`               | The top and the body of a screen                        |
| `Sheet` (through `FormScreen title`)      | Every form: it comes up over the screen that opened it  |
| `Card`, `SectionTitle`, `Row`, `IconTile` | Lists                                                   |
| `Button`, `LinkButton`, `IconButton`      | One `primary` per screen                                |
| `TextField`, `DateField`, `Options`       | Fields, with their error under them until I change them |
| `Segmented`                               | Two to four short options                               |
| `Note`                                    | A message that stays in the screen, with what I can do  |
| `Empty`                                   | A list with nothing in it, with how to begin            |
| `confirm`, `notify`                       | A question, or something I must know                    |
| `showToast`                               | Something went well; it goes away by itself             |

## Motion

Opening is smooth and closing is quick. The durations are in `motion.ts`.

| What                       | Opens                            | Closes            |
| -------------------------- | -------------------------------- | ----------------- |
| Sheet                      | Goes up, 280 ms                  | Goes down, 200 ms |
| Question                   | Grows from 94 %, 180 ms          | Fades, 120 ms     |
| Message (toast)            | Goes up, 220 ms; stays 3.5 s     | Fades, 200 ms     |
| Tab                        | Fades                            | –                 |
| A field with a new error   | Shakes once, 260 ms              | –                 |
| "Can spend" after a change | Counts to the new amount, 450 ms | –                 |

"Can spend" does not count when the app opens: the number must be there at once.

On Android the phone also gives a touch when something is saved, deleted or chosen (`haptics.ts`). Never when something fails: the words say it.

## Words

- **A field:** what is wrong and how to fix it, under the field. "You can take up to 100 € from Livret A."
- **It could not be saved:** a question box that says that nothing has changed. What I wrote is still there.
- **A question** names what it is about, and its buttons say what they do: "Close Travel?" → "Close pocket" / "Cancel". Never "Are you sure?" with "Yes".
- **Leaving a form** with something written asks first.
- **Success:** short, with the result. "Expense saved. You can spend 677.50 €."
- **An empty list** says what will be in it, and has the button that starts it.
- Simple English, first person for what is mine, and no blame.

## Access

- Everything that can be tapped is at least 44 high, and has a role and a name for screen readers.
- Text has a contrast of at least 4.5:1 in both themes; big text and the edges of fields, 3:1.
- Messages are read aloud when they appear.
