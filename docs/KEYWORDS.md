<!--
Agents: this file is print vocabulary (`.cursor/rules/keywords.mdc`). Player
sections render on the Rules tab; HTML comments are stripped.

New and edited print uses this file. The current game is `docs/GAME_STATE.md`.
Reuse [Mark], [Strip], and [Modify]. Do not mint a verb. A new token joins
[Mark] / [Strip]. Timing stays a prefix. Never “Whenever…”.
Tag is an operation. Assist is on the Fighter. Cards are Response or Modify.
-->

## Keywords

### Current print

A Fighter prints one or more colors: yellow, blue, or red. A card prints zero or more colors. A card with no color is colorless. A Technique may print colors. A card carries combat traits. When you use the card as a hit, the card’s traits apply and its effect does not. A hit ignores color. When the card is a Technique input, the first card must print a color the Technique asks for, or a color the Active Fighter prints when the Technique asks for no color, and match the Technique’s first class. The second card matches strength, strike, or sequence role. Color is not required for the second card. A Technique requirement lists those inputs (`Yellow Kick + Light:`). It does not use `On attack:`. Strength sets Meter. A card hit’s damage is Strike from strength: light 1, medium 2, heavy 4. A Technique’s damage is its printed `[Strike N]`.

Cards are Response or Modify. Block, Counter, Parry, and redirect are effects, not card types. An EX card is a Modify, not a card type. EX is not a bracket. `[Counter]` negates the previous chain card and does not end the sequence. It does not negate a hit, and it is not legal when the top object is an EX card. `[Parry]` negates a hit, including a hit an EX card replaced, leaves you offensive, and ends the sequence. `[Block N]` lowers the next damage by N and does not cancel the hit. A Modify changes a card’s face identity, a moveset, a target, or a Tag. An EX Modify may also replace a qualifying attack when that card’s Fighter is your Active Fighter and the attack is theirs. `[Moveset]` followed by that moveset’s name attaches it to the Fighter. The card stays in the equipment zone. Tag is an operation. Assist is a Fighter ability. Every card, including Parry, Brace, and Counter, can be used as a hit.

A card or Technique may print a combat role: Attack, Defense, or Throw. Those words are print, not a bracket. Throw is printed on the card or Technique. A punch or kick card hit is Attack unless the card prints Throw. Grab is printed on the card. A plain Grab prints Grab and does not print Throw. Defense answers a plain Grab. Low Blow prints Grab. Parry and Brace print Defense for a clash. Counter prints no Defense role. A Technique uses its printed combat role. Collar Tie prints Throw. Crushing Throw prints Throw. Power Grab Throw prints Throw. Shoulder Toss, Leg Catch, and Close Toss print Throw. Rolling Throw and Close Throw print Throw. Any Fighter can commit a Throw card. Magnus prints red and yellow. Collar Tie asks for red or yellow. A clash cost is the Meter paid to commit that card or Technique to a clash. Missing clash cost means it cannot clash. Cost 0 is legal. Do not write a new bracket for clash, Attack, Defense, Throw, or Grab.

`[Replace]` writes a named face identity onto a card in your hand for the rest of the match. `[Choose face]` writes a face identity onto a card in your hand. `[Tag out]` makes the opponent’s Active Fighter leave. They choose a living Reserve. The Fighter who leaves is not defeated, and Tag is not spent. No living Reserve: nothing happens. When that line also says the Fighter cannot `[Tag in]` until the end of its next turn, that Fighter cannot be Tagged in during its controller’s next turn.

Meter is one shared pool. A card’s play cost, when it has one, is the Meter you spend to play that card. Do not also write “Spend N Meter” for that same cost. Meter for a mode that is not the only way to play the card stays in the rules text.

`[Redirect N]` sends N of the next attack damage in this Chain to the named Fighter. That damage may be a hit or a Technique. Damage above N stays on the Fighter who was hit. The redirect ends when that Chain ends.

`[Draw N]` does not attach to a Fighter and does not repeat without a restriction or a condition, unless it is part of a Technique or an Assist. `[Discard N]` puts N cards from your hand into your graveyard. You choose which cards. When a line prints `[Draw N]` and then `[Discard N]`, you draw first.

Timing stays a prefix (`On attack:`). Never “Whenever…”.

### New tokens

A new token does not get its own verb. It joins an existing operator:

| Print | Use |
|---|---|
| `[Mark N X]` | Place N of token X. |
| `[Strip N X]` | Remove N of token X. |
| `[Modify]` | Change a card’s face identity, a moveset, a target, or a Tag. |

Dodge is not current print. Shield is not a resource. Do not print `[Forge]`, `[Requires]`, `[Spend]`, `[Generate]`, `[Empower]`, `[Pierce]`, `[Convert]`, `[Desynthesize]`, or an attribute-only verb on a new card.
