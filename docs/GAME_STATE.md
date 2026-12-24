# Current game state

Source for later updates to `docs/RULEBOOK.md`, `docs/KEYWORDS.md`, and `docs/OPEN_DESIGN.md`. This file does not replace the rulebook.

Facts below are either a recorded decision or a named engine symbol. A behavior that is still in `src/server` and will not be used is omitted. Where the server and a decision disagree, the disagreement is a question in `docs/specs/031-docs-canon-cleanup.md`. It is not resolved here.

Player words are the words for the new game. The engine name is the identifier in `src/server` today.

## Omitted

These remain in the server to avoid rewiring. They are not current play.

| Player word | Engine | Why it is omitted |
|---|---|---|
| Ritual | `CardZone` `"ritual"`, `ritual` on a card, `RitualOrientation` | Dead. Will not be used. |
| Overload | `CardZone` `"overload"`, `overload` on a card | No longer used. |
| Turn-pool symbols | `expireTurnSymbols` deletes every symbol instance at end of turn | Leftover. Still runs. Omitted. |
| Meter per HP | `grantMeterFromStrike` grants `meterPerDamageDealt` (1) per HP lost on an `attack` link, to both the dealer and the damaged Fighter’s owner | Leftover from an older Meter implementation. Still runs. Omitted. |
| Shield | `shields` on a Fighter, `grant-shield`, `remove-shield`, `ignoreShield` | Leftover. The damage function does not spend it. Omitted. |
| Empower, Pierce, Desynthesize, Convert, forge yield, forge bank, the first synthetic forge, Overcharge’s pip source | Those effects remain in the server. No card in the current list uses them | Not current play. Omitted. |
| Attribute-exclusive verbs | Old glossary tables that give a verb to one attribute | Not current print. Omitted. |
| Dodge | No miss effect | Not current play. The glossary still names it. A new card does not use it until a card needs it. |

## Same operation, two names

| Player word | Engine name | What is settled |
|---|---|---|
| Replace | `replaceFaceId`, Modify subject `face` | Writes a named face identity onto a card in your hand for the rest of the match. |
| Choose face | Modify subject `face` | Writes a face identity onto a card in your hand. |
| Block | `reduce-damage`, and `reduceBy` | Lowers damage. Brace’s `[Block 2]` is `reduce-damage`. Not attack prevention. |

## Equipment

A card can be attached to a Fighter. The engine zone is `"equipment"`. A moveset Modify does this in `src/server/reducer/cardModify.ts`: it moves the card to that zone and attaches it to the Fighter.

Card types in `src/server/model/cards.ts` are `modify` and `response`. A Modify that attaches may be called Equipment. An EX card is not a third type. It is a Modify whose `subtypes` include `ex` (spec `035`).

`src/server/content/cards/card-anchor.json` is a one-shot Modify named Anchor. It does not attach. You play it on your turn during actions. It enters the Chain. When it resolves and is not negated, you choose one option: `[Draw 2]`, then `[Discard 1]`; or spend 4 Meter, then `[Draw 3]`, then `[Discard 1]`. You choose the discarded cards from your hand after the draw. The 4 Meter is spent when you choose that option, not when the card is played. If you have less than 4 Meter, that option is not offered and the first option resolves without a prompt.

The equipment play path that is not used by a moveset Modify is not current play. This file does not describe it.

## Draw

“Tied to a Fighter” means attached to a Fighter.

A draw effect does not trigger more than once without a restriction or a condition. Examples the user named: discarding cards, a Meter cost, a specific action, or a specific condition. The condition examples are a specific Technique being played, or a certain pattern. This file does not define “pattern,” and it does not treat that list as closed.

An attached draw is acceptable when it is part of a Technique or part of an Assist. It is also acceptable when it has a restriction or a condition and is not part of either. Examples: draw 2 and discard 1; pay X Meter to draw that many cards. The list is not closed. X is not a number in this file. 2 and 1 are an example, not the only legal amounts.

## Faces

Faces and face cards stay as internal data. Grab detection reads the card `grab` field. A rewritten card is a Grab hit when the card prints Grab or the rewritten face is a grab face. Replace and Choose face still write face ids. A Technique does not ask for a named face. This file does not yet state later face-card rules.

## Current preset

The current game is `TAG_FIGHTER_RULES` in `src/server/model/config.ts`. `DEFAULT_RULES_CONFIG` is not the current game. `rulesConfigForLoadout` always returns the tag preset. This file does not teach that default.

Under the current preset the opening hand is 5. The live match has no dice. Each turn, including the first, draws under exactly one master rule (`turnDrawMode`). `fixed` draws `cardsDrawnPerTurn` cards. `up-to` draws until that player's hand has `cardsDrawnUpTo` cards, and draws nothing when the hand already has that many. The preset is `up-to` and draws until the hand has 5. The other amount is stored and not applied. A match never draws under both rules. The amount is at least the number of cards that player played during the opponent's turn (`cardsPlayedOnPreviousTurn` in `src/server/reducer/commands/turn.ts`). Those cards have already left the hand, so an up-to draw that only looks at the hand draws nothing when the hand is still at 5. The greater of the two amounts is what `finishTurn` draws. A finisher that passes the turn uses that same draw.

## Board

Each player has three Fighters. `frontlineSlots` is 1. The first Fighter in the squad starts as the Active Fighter, in position `frontline`. The other two start in position `back`. They are Reserve. When the Active Fighter changes, `setActiveFighter` puts the new Active Fighter on `frontline` and every other living Fighter on `back`.

A sequence hit’s target is the opponent’s Active Fighter. Range is a check on the old attack action (`targetingError`). Reposition is `reposition-creature`. No card in the current list uses either. A hit does not choose a back-row Fighter.

Defeating the Active Fighter opens `replace-ko-active` when a living Reserve remains and no decision is already pending. The owner names a living Reserve. The defeated Fighter stays defeated. The choice spends no Tag and no Meter, and it is not a Chain object (`resolveReplaceKoActive`). The sequence result of that defeat is recorded under Sequence. If a decision is already pending, the choice is skipped. If no living Reserve remains, there is no choice. Defeating a Reserve does not open that choice.

## Victory

`loseMatch` ends the match. The named player loses. The other player in `playerOrder` wins. `status` becomes `"finished"`.

`wipeVictory` is on. `checkVictory` in `src/server/reducer/victory.ts` runs. A player whose every creature is `defeated` loses. If both players are in that state, `activePlayerId` loses.

Drawing from an empty deck is a loss. `drawCards` in `src/server/reducer/zones.ts` calls `loseMatch` for that player. There is no reshuffle. Milling an empty or short deck does not end the match.

Defeating a creature marked legendary does not by itself end the match. `checkVictory` does not look at that flag.

## Turn

The turn phase is `actions` (`TURN_PHASE_ORDER`). Ending the turn is the `END_TURN` action, not a second phase. Turns start in actions.

A match starts on turn 1, phase `actions`. The first player in the setup list is `activePlayerId` and the Aggressor. Setup deals the opening hand to both players. The first player then draws for the start of turn 1 under `turnDrawMode`. The preset draws until the hand has 5, and the opening hand is already 5, so both players start with 5 cards.

A card hit is `USE_CARD_HIT`. A Technique is `USE_TECHNIQUE` with two hand cards.

`END_TURN` is the active player’s action. The opponent becomes `activePlayerId`, the turn number increases by 1, that opponent draws for the start of their turn under the same `turnDrawMode` (the preset draws until the hand has 5, and at least as many cards as they played on the turn that just ended), victory is checked, and the phase becomes `actions`.

## Meter

Each player has one Meter pool. It starts at 0. It is not cleared when the turn ends or when a Tag switch happens. The cap is 8 (`meterCap`). A spend larger than the pool does not happen (`INSUFFICIENT_METER`).

A sequence hit that conducts, is not negated, and whose declared target is not already defeated spends that hit’s `meterCost` first. If the spend fails, the hit does not grant Meter and does not apply its effects. If the spend succeeds, the player who declared the hit gains its printed `meterGain`, and also 2, 3, or 4 when the hit’s strength is light, medium, or heavy. The owner of the Fighter the hit was declared against gains 1. This grant does not add Meter per HP lost (`grantSequenceHitMeter` in `src/server/reducer/meter.ts`). Light, medium, and heavy do not set the damage. The damage is the printed `[Strike N]`.

Playing a card spends its `meterCost`. An exceptional mode also spends `exceptionalMeterCost`. An Assist spends `exceptionalAssistMeter` when that number is greater than 0, and spends nothing when the field is omitted (`src/server/reducer/commands/assist.ts`). A Tag switch does not spend Meter (`performTagSwitch`).

`playCard` spends that card Meter only after the play is legal, and `spendMeter` refuses a spend larger than the pool before it changes the pool. Sequence-hit `meterCost` is a different payment: it stays on conduct, in `conductCombatAction`, as the paragraph above describes. An EX card uses the card payment. Replacing an attack does not also pay, spend, or grant the sequence-hit Meter. A later Parry or Counter does not refund card Meter. The cap is 8, so a card cost of 8 is the whole pool and is legal when the player has 8. Spec `035`.

A clash cost is `clashCost` on the card or Technique. It is separate from play cost and from the hit’s conduct Meter. Missing `clashCost` means that card or Technique cannot be committed to a clash. Cost 0 is legal. `CLASH_COMMIT` and `CLASH_COMPLETE_TECHNIQUE` spend it when the answer is legal. The original hit does not pay a clash cost just for being declared. Spent clash Meter stays spent.

## Sequence

The sequence is not a phase. The states the engine sets are `open` and `combo`. `finished` is a third name in `OFFENSIVE_STATES` and it accepts no role. No current path sets it.

Entering `actions` calls `beginOffensiveWindow` for `activePlayerId`. That player is the Aggressor, the state is `open`, and the used sequence-action list is cleared. A new match starts the same way for the first player.

Only the Aggressor may declare a sequence hit. In `open`, the only legal role is starter. In `combo`, the legal roles are extender and finisher. Those same roles stay legal after Tag on this turn (`sequenceRoleFits`). A finisher ends the sequence.

A live hit is `USE_CARD_HIT`: one hand card, and one of your Fighters as the source. That Fighter may be Active, Reserve, or defeated. The card’s traits are the hit, and the card’s effect does not happen. A hit ignores color. The card leaves the hand. Strike comes from strength: light 1, medium 2, heavy 4. Each Fighter prints exactly 3 Techniques. A Technique is only the Active Fighter. Its two inputs are two different cards in your hand. The first card must print a color the Technique’s `colors` asks for, or a color the Active Fighter’s `colors` prints when the Technique asks for no color, and match the Technique’s `primary` requirement. The other matches the Technique’s `secondary` requirement. Color is not required for the second input. A colorless card may fill the second input and cannot fill the first. One card cannot fill both inputs. Both cards leave the hand. The Technique’s damage is its printed Strike. The Technique’s sequence role is the sequence gate for that action. The declared target is the opponent’s Active Fighter when the hit resolves. Tag, Call Out, and `[Tag out]` that resolve before the hit change who that is, so the hit lands on the new Active Fighter. Shift is what aims that hit at a chosen Fighter instead. When more than one Shift aims that hit, the last one played is the aim that stays. `followsActive: false` is that pin: a later Shift in the drain sees it and leaves the hit alone. A hit with `exReplaced` cannot be aimed by Shift. Hits and Techniques use hand cards.

Fighter `colors` is an array of `yellow`, `blue`, or `red`, at least one, unique. Vega prints yellow. Ryu prints blue. Magnus prints red and yellow. Technique `colors` is optional. When it is present, the first input must print at least one of those colors, even when the Active Fighter does not print that color. When it is omitted or empty, the first input must print at least one color the Active Fighter prints. Card `colors` is an array. Omit or empty means colorless. A multi-color card fills the first input when it prints one of the required colors. The primary requirement uses the same class vocabulary as the secondary: `hitType`, `hitStrength`, both together, or `sequenceRole`. It is not a named face. The secondary requirement is a named face, a sequence role, a face type still listed in `FACE_TYPES`, or a hit class. A hit class is `hitType` (punch or kick), `hitStrength` (light, medium, or heavy), or both together. `movement` is not a face type. Attack versus movement is not a requirement. A face that used to be movement is `faceType` `attack` and keeps its strength and strike. Matching reads the card’s combat traits. A rest-of-match face rewrite still changes those traits the way it does today.

Ryu Form (`card-ryu-form`) writes Form (`face-form`) onto a card in your hand for the rest of the match. Form opens the sequence when you use a card with that identity and the sequence is still `open`. A starter is still illegal in `combo`. Low Blow (`card-low-blow`) writes Power Grab onto a card in your hand.

Declaring a card hit spends `face:<id>` for that face identity. Declaring a Technique spends `technique:<id>` only. A card whose identity already hit can still be a Technique input. Those ids cannot be declared again while they are on the Chain or in `usedSequenceActionIds`. `attacksPerCreaturePerCombat` is the cap on the old attack action. It does not cap these hits.

Ending a sequence hands the turn to the opponent, except when an extra actions phase is queued. That exception is decided (spec `035`): the sequence ends, `extraActionPhases` decreases by 1, and `beginOffensiveWindow` runs for the same player. The phase stays `actions`. The turn number does not increase. No card is drawn. The extra phase is not a new turn. Whether every other sequence end is a different operation from ending a turn is not decided. Until that is decided, every other end is still that one handoff (spec 031 Q48).

A sequence steal happens only when a starter Attack wins a clash against a Throw. `endTurnWithoutDraw` passes the turn, increments `turn`, and skips the draw. `stolenSequence` is true. The thief is `activePlayerId` and the Aggressor. The winning starter conducts from the card already committed. The thief continues with remaining hand. When that stolen sequence ends, `stolenSequence` clears and the ordinary turn pass runs, including the draw up to 5. A Brace win, or a starter that wins against an Attack, does not steal. Vega restart and an extra actions phase at a stolen sequence end are unsettled in `docs/OPEN_DESIGN.md`.

A sequence hit that is marked `exReplaced` does not apply its original effects, its original Strike, or its sequence-hit Meter spend and gain. If it is not negated, it still settles its sequence role. A finisher still ends the sequence, including the extra-phase exception above. Spec `035`.

A sequence hit that resolves and is not negated does one of these:

- A starter or extender that hits and does not end the sequence adds 1 to that player’s combo count and sets the state to `combo`. The Aggressor stays the same.
- Ryu (`creature-ryu`) sets `halveStarterDamage` and `grapplerStarterWhiff`. This applies on every turn he is the Active Fighter, including each time he tags in. A starter Strike that still lands on that Active Ryu is `Math.floor(amount / 2)` after redirect and before other modifiers. Extenders and finishers are full. The attacker's Active Fighter is the Grappler check, not the Fighter who owns the face. When that Active Fighter's `archetype` is `grappler`, the first starter of the turn against that Ryu whiffs: the action id is marked used, `starter-whiff:<targetId>:<turn>` is stored in `usedSequenceActionIds`, the sequence stays `open`, combo does not increase, and the hit grants no Meter. The next starter hits at half damage and enters `combo`. A later turn uses a new mark, so the first starter whiffs again. When the attacker's Active Fighter is not a Grappler, one starter hits and enters `combo`.
- Magnus (`creature-magnus`) sets `executedGrabOrTechniqueBonus` to 1 and `lightStarterPunish` to 2. When a combat action he sources conducts, and it is not negated, not a whiff, and not blocked by a failed Meter spend, each damage effect on that action gains 1 if the action is a Grab card hit or a Technique. A Grab card hit is a card that prints `grab`, or a rewritten card whose rewritten face is a grab face. A Technique gains that 1 once. The bonus is applied when the action conducts, so an EX card that replaced the Strike includes it on the damage that conducts. A negated or whiffed action still deals 0. When the opponent declares a light punch or light kick starter, including a light starter Technique, and including when a later response negates that starter, each living Magnus on the other team stores `delayedAttackBonus` as `{ amount: 2, availableOnTurn: turn + 1 }`. A defeated Magnus is not armed. A second qualifying starter before the bonus is spent overwrites that same amount for the new following turn and does not raise it past 2. On `availableOnTurn`, his next sequence attack (a face hit, a Technique, or a hit Assist he sources, including EX damage substituted onto that attack) deals that +2, then the bonus is cleared. It does nothing on the turn the starter was declared. If he does not spend it, the end of `availableOnTurn` clears it. Ryu's halve and grappler whiff still apply to the amount that lands.
- Vega (`creature-vega`) sets `restartSequenceAfterOpponentEnd`. This applies when she is the aggressor's living Active Fighter. An opponent's non-combat effect that would hand off the sequence after the Chain starts a new sequence instead, if a legal starter still exists (`restartSequenceAfterOpponentEnd` in `src/server/reducer/sequenceRestart.ts`, called from the chain drain before `handoffSequenceTurn`). Parry is that effect: it negates the hit and `endsSequence`. The new sequence is `open`. The aggressor and the active player stay. That player's combo count becomes 0. `usedSequenceActionIds` keeps every hit and Technique already spent, and the negated action is added even though it dealt no damage, so it cannot be declared. Extenders and finishers are illegal until a starter hits. Meter already gained stays. A legal starter is a face hit, a Technique, or a hit Assist the aggressor can declare with the state `open` and those spent ids. If none exists, the handoff happens as it does otherwise. Her finisher, `END_SEQUENCE`, a KO handoff, and an extra actions phase do not restart the sequence. A sequence whose Active Fighter does not set this flag does not restart.
- A finisher ends the sequence. The turn is handed to the opponent, unless an extra actions phase is queued. Then the same player stays the Aggressor for that phase. Otherwise the opponent’s next `actions` window makes them the Aggressor.
- `END_SEQUENCE` is the Aggressor’s action. It ends the sequence, so the turn is handed to the opponent, unless an extra actions phase is queued.

Counter negates the previous chain card and does not end the sequence. It refuses a hit and an EX card. Parry negates an attack, including one marked `exReplaced`, and ends the sequence, so the turn is handed to the opponent unless an extra actions phase is queued. When Vega is the aggressor's living Active Fighter and a legal starter still exists, that handoff starts a new sequence instead, as the Vega bullet above describes. No card in the current list sets `passesInitiative` or `seizesOffense`.

Defeating a Fighter clears that owner’s combo count (`promoteOnKo`). A starter or extender that caused the defeat still enters `combo`, and the player who hit stays the Aggressor. A finisher that caused the defeat still ends the sequence, so the turn is handed to the opponent unless an extra actions phase is queued. If the defeated Fighter was Active, a living Reserve remains, and no decision is already pending, that owner chooses the new Active Fighter before the hit finishes settling.

## Tag

`TAG` is the active player’s action during `actions`, at most once per turn. It is legal in an opening window or a closing window (`tagWindow` in `src/server/rules/offensive.ts`). The opening window is before any face, Technique, Assist, card, attack, or sequence end. The closing window is while that player is the Aggressor and the offensive state is `combo`. A Chain, a pending decision, a second Tag, or a Finisher already resolved this turn closes both windows.

The chosen Fighter must be a living Reserve and must not be Tag-in locked. The Active Fighter must not be defeated. The Tag enters the Chain. If it resolves and is not negated, that Reserve becomes Active, the previous Active becomes the other position, and that player’s combo count becomes 0. Meter is not spent. A Tag declared in the closing window ends the turn after the switch (`conductTag`).

`[Tag out]` is a different operation (`beginTagOut`). It asks the opponent to choose a living Reserve to become their Active Fighter. It does not spend Tag or Meter. If that effect says the Fighter who left cannot Tag in, `tagInLockedUntilTurn` is `turn + 2`, and `tagInLocked` is true while `turn` is less than that number. No living Reserve: nothing happens. A Fighter who is already defeated is not Tag-out’s target.

## Assist

`ASSIST` names one of your Fighters who is not Active. That Fighter may be defeated. The Active Fighter cannot Assist. The Fighter needs a non-empty `assistEffects` list. Each such Fighter can Assist once per turn.

A hit Assist spends `exceptionalAssistMeter` when that number is greater than 0. It is legal on your turn during `actions`, while you are the Aggressor, and only when that hit’s sequence role fits. It is not legal in a reaction window. Vega Cross is an extender: light punch, `[Strike 2]`. Ryu Seal is a finisher: medium punch, `[Strike 3]`. Both are `assist-hit`. The link is a `combat-action` aimed at the opponent’s Active Fighter. Conduct goes through `conductCombatAction`: Strike damage, combo, and Meter from strength. A finisher ends the sequence, so the turn is handed to the opponent. A finisher and an extender are legal only in `combo`, with no Chain open. Those same roles stay legal after Tag on this turn.

An Assist that is not a hit can be declared on your turn during `actions`, or in a reaction window when you have priority and an opponent’s sequence hit or Technique is on the Chain. Magnus Wall is that kind. If it resolves and is not negated, its effects are applied (`conductAssist`).

## Chain

A face action, a Technique, a hit Assist, Tag, a Response, and a Modify each go on the Chain before they take effect. The Chain is a stack. The last object added is the top.

Adding one of those objects opens a reaction window (`reaction-priority`). The player who added it keeps priority. That player may add another legal object or pass. A pass gives priority to the opponent and counts as one pass. Two passes in a row, with nothing added between them, close the window. The Chain then resolves from the top down. No new window opens between objects (`drainChain`).

During the window the priority player may pass, play a Response, play a Modify that names a subject, declare an Assist that is not a hit, or play an EX card when the EX section says that play is legal. A face action, a Technique from two hand cards, and `END_SEQUENCE` are not legal in the window. Tag is refused while a decision is pending (`tagWindow`). Clash uses this same window.

`USE_CARD_HIT` stamps `cardInstanceId` and `combatRole` onto the combat-action link. A card hit uses the printed `combatRole`. A punch or kick hit is Attack unless the card prints Throw. If the card prints Throw, the hit is a Throw even when the card also prints Grab. Low Blow prints `grab` and `combatRole` attack, so it stays a Grab Attack. A Grab hit sets `grabHit` when the card prints `grab` or the rewritten face is a grab face. A Technique is not a plain Grab hit. `USE_TECHNIQUE` stamps the Technique’s printed `combatRole`. Collar Tie (`technique-magnus-collar-tie`) prints Throw and asks for red or yellow. Crushing Throw (`card-crushing-throw`) prints Throw. Power Grab Throw prints Throw. Shoulder Toss (`card-shoulder-toss`), Leg Catch (`card-leg-catch`), and Close Toss (`card-close-toss`) print Throw. Rolling Throw (`technique-vega-rolling-throw`) and Close Throw (`technique-ryu-close-throw`) print Throw. Any Fighter can commit a Throw card. `CLASH_COMMIT` commits a matching hand card and spends `clashCost`. Defense answers Attack and answers a plain Grab hit. A starter Attack answers Throw. Counter cannot clash. `CLASH_COMPLETE_TECHNIQUE` uses the waiting hit card, even though it is already in the graveyard, plus one matching hand card. The waiting hit may fill either Technique input if it qualifies. Completing a Technique is that player’s one clash answer. Power Grab Throw is a finisher and cannot complete while the sequence is `open`. Collar Tie is a starter Throw and can complete while the sequence is `open`. Defense beats Attack. A starter Attack beats Throw. Throw beats Defense. A winning Brace negates the waiting hit and does not end the sequence. A winning Parry negates the hit and ends the sequence. `PLAY_CARD` of Parry or Brace remains the Response path when the player is not using the clash commit. An unanswered hit resolves as today.

A Response is legal only when an opponent’s object is on the Chain and is not already negated. Counter negates the top object when that object is a card. It refuses a hit (`combat-action` or `attack`). It also refuses an EX card: `linkMatchesNegateCard` is false when that card’s `subtypes` include `ex`. Ordinary attacks stay uncounterable. Parry is legal when a waiting hit would damage your Fighter, including a hit marked `exReplaced`. The attack’s kind stays `combat-action`, so Parry still sees it. Brace uses that same target check.

A card’s Meter is spent when the card is played, before the window reopens, and only if that play was legal. Crushing Throw and Air Launcher set `meterCost` to 8. Open Palm’s 2 Meter is `meterCost`, spent on every play. Call Out’s 2 Meter is `exceptionalMeterCost`, and Call Out is played in that exceptional mode. A sequence hit’s `meterCost` is spent when the hit resolves and is not negated, as recorded under Meter. An `exReplaced` hit skips that spend and its Meter gain. A hit Assist spends `exceptionalAssistMeter` when it is declared. There is no automatic refund.

A one-shot Response or Modify leaves the hand for the graveyard when it is played. A moveset Modify stays in hand until its link resolves, then moves to the equipment zone. A negated object does not apply its effects. A negated hit does not add combo. A negated EX card does not apply its body. Meter spent to play it stays spent.

## EX

Spec `035`. These names are the ones the implementation adds. They are not in `src/server` yet: subtype `ex`, card field `exGate`, chain flag `exReplaced`, creature field `attackBannedOnTurn`, game field `extraActionPhases`. The deck cap is checked in `validateTacticsDeck`.

An EX card is `type` `modify`, `subtypes` includes `ex`, exactly one `fighterRestriction`, and a Meter `meterCost`. It is a one-shot. It is not a card type. `CardType` stays `modify` and `response`.

After a player declares a sequence hit they keep `reaction-priority`. An EX card is legal only then, and only when the top link is a non-negated `combat-action` that player controls and that matches `exGate`. Nothing may already sit above that attack. After that player passes, or after any other link is added, EX is illegal. No second priority system.

`exGate` has `sequenceRole`, `hitType`, and an optional `hitStrength`. Omitted strength matches any strength. The check is those fields on the top `combat-action`, not a technique id. The `fighterRestriction` Fighter must be that player’s Active Fighter, and the hit’s `sourceCreatureId` must be that Fighter. Living on the squad is not enough. A matching hit from another Fighter is illegal, including when the named Fighter is Active and the other Fighter declared the hit.

A successful play spends `meterCost` in `playCard` before the window reopens, sets `exReplaced` on that attack, and pushes the EX card above it. The attack stays a `combat-action`. Priority stays with the same player. The attack’s original effects, original Strike, and sequence-hit Meter spend and gain do not run. If the attack is not negated, conduct still settles the sequence role. A Modify subject `target` is illegal while the link it would aim has `exReplaced`. `applyCardModify` leaves that link’s target alone. Shift is that Modify.

When the EX link resolves, if that attack is already negated, the body does not apply. If it is not negated, the body applies. Chain resolution stays top-down.

Crushing Throw (`card-crushing-throw`, Magnus, `meterCost` 8) gates on finisher and punch. The body, in order: Strike 6 as chain-attack damage to the attack’s declared target; `[Draw 2]`, then Strike 2 for each of those newly drawn cards that prints Grab. Then `attackBannedOnTurn` is set to `turn + 2` on that Magnus.

On the turn equal to `attackBannedOnTurn`, that Fighter cannot declare a card hit, a Technique, or a hit Assist. Responses, a non-hit Assist, Tag, and other Fighters’ attacks stay legal. The ban is not set if the body does not resolve. It does not apply on any other turn number. An extra actions phase of the turn it was played is still that turn, so the ban does not apply there.

Air Launcher (`card-air-launcher`, Vega, `meterCost` 8) gates on finisher and kick, any strength. A kick finisher matches. The body, in order: Strike 3 as chain-attack damage to the declared target; `[Draw 3]`; then `extraActionPhases` increases by 1.

`extraActionPhases` starts at 0. One Air Launcher resolution adds 1. When a finisher would `passTurnAfterSequence` / `endTurn`, or when `drainChain` would `endTurn` because `endSequenceAfterChain` is set, a count above 0 decreases by 1 and `beginOffensiveWindow` runs for the same player. The phase stays `actions`. The turn does not increase. No card is drawn. One resolution does not loop. A later Air Launcher can grant another phase. The player’s `END_TURN` action does not spend the count. The extra phase is not a new turn.

Tag Skirmish includes one copy of each card. EX is not a print bracket.

## Deck and hand

The current preset’s shared deck has 30 to 40 cards, with at most 3 copies of one card. `TAG_FIGHTER_RULES` sets `deckMaxResponseCombat` to 9, so that deck may include at most 9 Combat cards in total. Parry, Brace (the Block card), and Shift count. Counter does not. Shift stays a Modify; its play does not change. An EX card whose only subtype is `ex` does not count toward that Combat cap. `validateTacticsDeck` also allows at most 2 EX cards for each `fighterRestriction`, counted separately, copies included. Three copies of one EX card fail that cap even though the copy cap is 3. A deck may include an EX card for a Fighter who is not in the squad. Playing it still requires that Fighter to be on the squad, living, and Active, and the hit must be that Fighter’s. `DEFAULT_RULES_CONFIG` sets `deckMaxResponseCombat` to null and has no Combat cap. The opening hand is 5. Each turn then draws under `turnDrawMode`. The preset is `up-to` and draws until the hand has 5 (`cardsDrawnUpTo`). `fixed` would draw `cardsDrawnPerTurn` and is not applied while `up-to` is selected. The draw is also at least the number of cards that player played on the opponent's turn. There is no maximum hand size (`maxHandSize` is null, and `drawCards` does not discard down). Drawing from an empty deck loses, as recorded under Victory.

Faces remain internal identity data on cards for Replace, Choose face, and the rewrite bridge that still treats a rewritten grab face as a Grab hit. Grab itself is the card `grab` field. Faces are not a Technique requirement and not a loadout deck or a die. Ryu Form (`card-ryu-form`) writes Form (`face-form`) onto a card in your hand. The forge-pool rule that copies an already-installed face (`eligibleFacesForForge`) is not current play.

## Damage

`dealDamage` in `src/server/reducer/resolution.ts` does this, in order:

1. A living ally with `redirectDamageThisTurn` takes some of this damage only when the damage is marked `chainAttack` (a hit or Technique Strike on the Chain). The ally takes up to that number. The redirected part is applied to that ally without the original options, and the charge is spent even when the Strike was smaller. Any charge still left is cleared when that Chain finishes (`clearChainRedirects`).
2. `nextIncomingDamageBonus` is added once, then cleared.
3. `nextIncomingDamageReduce` is subtracted once, then cleared. Brace’s `[Block 2]` adds to that number through `reduce-damage`. `reduceBy` is the same kind of reduction: Block. It lowers damage. It does not cancel the hit.
4. Attached cards and the Fighter’s standing `on-take-damage` abilities with `reduceBy` lower it further. A silenced Fighter skips those.
5. When the damage is marked `fromAttack` and the Fighter has `attackPreventCount`, one count is spent and the rest of this damage is prevented. Parry’s `grant-attack-prevent` adds to that count and also marks the waiting `combat-action` negated, so the hit is skipped before damage. A sequence hit’s own effects are not marked `fromAttack`.
6. What remains is added to `damage`. The Fighter is defeated when `damage` reaches that Fighter’s `life`.

## Keywords in the current list

This list is the Tag Skirmish squad and deck only: Vega, Magnus, Ryu, and the cards in `deck-tag-skirmish`. It is not the whole effect union.

| Print on those cards or faces | Engine | Note |
|---|---|---|
| `[Strike N]` | `damage`, or `assist-hit` when the Strike is an Assist | Faces, Techniques, Vega Cross, and Ryu Seal. |
| `+N damage` | `next-attack-bonus` | Secondary effect on a face. |
| `[Tag out]` and cannot `[Tag in]` | `tag-out` with `preventTagIn` | Vega Drill. |
| `[Replace]`, and Reforge Grip’s rewrite | `replaceFaceId`, or Modify subject `face` | Writes a face identity onto a card in your hand for the rest of the match. |
| `[Moveset]` | `modifySubject` `moveset` and `addedTechnique` | The card attaches in the equipment zone. |
| Tag | Modify subject `tag`, or the `TAG` action | Call Out. |
| `[Choose face]` | Modify subject `face` | Open Palm. Writes a face identity onto a card in your hand. |
| `[Redirect N]` | `arm-redirect-damage`, spent on the next `chainAttack` Strike | Magnus Wall. A hit or a Technique. Ends with that Chain. |
| Redirect that hit | Modify subject `target` | Shift. The whole hit changes target. The last Shift played on that hit is the aim that stays. |
| `[Draw N]` | `draw-cards` | Anchor. The draw happens before the discard on the same line. |
| `[Discard N]` | `discard-cards` | Anchor. You choose the cards from your hand. |
| `[Block N]` | `reduce-damage`, stored as `nextIncomingDamageReduce` | Brace is `[Block 2]`. Lowers the next damage by N. Does not cancel the hit. |
| `[Counter]` | `negate-card` | The Counter card. Negates the previous chain card. Refuses a hit (`combat-action` or `attack`). Also refuses an EX card (`subtypes` includes `ex`). Does not end the sequence. |
| `[Parry]` | `grant-attack-prevent`, and `endsSequence` | The Parry card. Negates the waiting hit, including one marked `exReplaced`, and leaves you offensive. Ends the sequence, so the turn is handed to the opponent. Does not refund Meter spent to play an EX card. |

Counter and Parry are separate. Only Parry ends the sequence. Counter does not negate an EX card. Parry does negate an EX-replaced hit. No Assist negates a card. EX is not a row in this table: it is not a bracket. Crushing Throw and Air Launcher are in the tag-skirmish deck. Spec `035`.
