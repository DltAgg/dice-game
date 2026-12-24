# Dice Skirmish — living rulebook

How the game **plays today**. Open this in the app under **Rules**.

<!--
Agents: player-facing how-it-plays. Update it in the same change as any
rules edit that changes play (`.cursor/rules/rulebook.mdc`).
The source for this text is `docs/GAME_STATE.md`. Unsettled questions stay
in `docs/OPEN_DESIGN.md`. Unmodelled print stays in `docs/DEFERRED_CATALOGUE.md`.
-->

---

## 1. Object of the game

Two players each have three Fighters. One is **Active**. Two are **Reserve**. Fighters stay for the whole match.

You lose when every one of your Fighters is defeated. The other player wins. If both players are in that state on the same check, the player whose turn it is loses. Defeating a Fighter marked legendary does not by itself end the match.

Drawing a card when your deck is empty loses. There is no reshuffle. Milling cards does not lose the match by itself.

## 2. What you bring

Each player brings three Fighters and one shared deck of 30 to 40 cards. A deck has at most 3 copies of one card. A tag-fighter deck may include at most 9 Combat cards in total. Parry, Brace (the Block card), and Shift count. Counter does not. Shift stays a Modify; its play does not change. The opening hand is 5. There is no maximum hand size.

A deck may also include at most 2 EX cards for each Fighter, counted separately. Two for Magnus and two for Vega are allowed. Three copies of one EX card are not, even though another card may still have 3 copies. An EX card may name a Fighter who is not in your squad. You still cannot play it unless that Fighter is on your squad, alive, and your Active Fighter.

Cards are **Response** or **Modify**. An EX card is a Modify, not a card type. Tag is an operation, not a card type. Assist is on the Fighter, not a card.

Each Fighter prints one or more colors: yellow, blue, or red. Each card prints zero or more colors. A card with no color is colorless. A Technique may print colors. Each card carries combat traits. When you use a card as a hit, those traits apply and the card’s effect does not. A hit ignores color. Any Fighter can use any card as a hit. When you play the card for its effect, the hit does not happen. A card used as a hit or as a Technique input leaves your hand the same way a played card does.

## 3. The table

The first Fighter in the squad starts Active, in front. The other two start in Reserve, behind. When the Active Fighter changes, the new Active Fighter moves to the front and every other living Fighter moves behind.

A hit targets the opponent’s Active Fighter. It does not choose a Fighter who is behind.

When your Active Fighter is defeated and a living Reserve remains, you choose who becomes Active. The defeated Fighter stays defeated. That choice spends no Tag and no Meter. If a decision is already waiting, the choice is skipped. If no living Reserve remains, there is no choice. Defeating a Reserve does not open that choice.

## 4. Match start

The match starts on turn 1, in actions. The first player in the setup list takes that turn. Both players are dealt their opening hand of 5. That first player then draws for the start of the turn. The current draw fills the hand to 5, so that opening draw adds nothing.

Each player has a Meter pool. It starts at 0. The cap is 8. It is not cleared when the turn ends or when you Tag.

## 5. Turn structure

A turn is the **actions** phase. Ending the turn is an action, not a second phase.

A match uses one turn-start draw rule. Draw a fixed number: you draw that many cards at the start of your turn. Draw up to a number: you draw until your hand has that many cards, and you draw nothing when it already does. The current match draws until your hand has 5 cards. A match never uses both rules.

Cards you played during the opponent's turn are drawn back when your turn starts, if that draw would otherwise be smaller than the number you played. A hand that already has 5 cards still draws those cards back. A finisher that hands you the turn uses this same draw.

When you end the turn, the opponent becomes the active player, the turn number goes up by 1, that player draws for the start of their turn, victory is checked, and the phase is actions.

An extra actions phase is not that. It is another actions window for the same player, on the same turn, after a sequence ends. You do not draw, and the turn number does not go up. Section 13 says when you get one.

## 6. Meter

A sequence hit that resolves, is not negated, and whose target is not already defeated spends that hit’s Meter cost first. If the spend fails, the hit does not grant Meter and does not apply its effects. If it succeeds, you gain the hit’s printed Meter gain, and also 2, 3, or 4 when the hit is light, medium, or heavy. The owner of the Fighter you hit gains 1. This is not Meter per damage.

A card hit’s damage is Strike from its strength: light 1, medium 2, heavy 4. A Technique’s damage is its printed `[Strike N]`. An Assist hit keeps its printed Strike.

Playing a card spends its Meter cost when the play is legal, before anyone else can answer. An illegal play spends nothing. An exceptional mode also spends its extra Meter. An Assist spends Meter only when that Assist prints a cost greater than 0. A Tag switch does not spend Meter.

A sequence hit’s Meter is a different payment. It is spent when that hit resolves and is not negated, as the first paragraph says. An EX card spends its own Meter when you play it. The hit it replaces does not also spend or grant its sequence-hit Meter.

A clash cost is a third Meter payment. It is the Meter printed on the card or Technique you commit to a clash. Missing clash cost means that card or Technique cannot clash. Cost 0 is legal. The player who commits the answer pays it. The original hit does not pay a clash cost just for being declared. Spent clash Meter stays spent.

Crushing Throw and Air Launcher each cost 8 Meter, the whole pool, paid when you play them. Open Palm costs 2 Meter whenever you play it. You choose a card in your hand, then `[Choose face]` writes a face identity onto that card. Call Out spends 2 Meter. That is an exceptional cost. A later Parry or Counter does not give that Meter back. You cannot spend the same Meter twice.

## 7. The sequence

The sequence is not a phase. It is **open** or in **combo**.

Entering actions makes you the Aggressor and opens the sequence. Only the Aggressor declares hits. From open, the only legal role is starter. From combo, the legal roles are extender and finisher. Tag on this turn leaves those roles as they are.

A card hit names one of your Fighters as the source. That Fighter may be Active, Reserve, or defeated. The card’s traits are the hit. Each Fighter has exactly 3 Techniques. A Technique is only the Active Fighter. It uses two different cards in your hand. The first card must print a color the Technique asks for, or a color the Active Fighter prints when the Technique asks for no color, and match the Technique’s first class: any punch, any kick, any light, any medium, any heavy, one strength together with one strike, or a sequence role. A card that prints more than one color fills that first input when it prints one of those required colors. A colorless card cannot fill the first input. The second card matches the Technique’s second class or sequence role. Color is not required for the second input. A colorless card may fill the second input. One card cannot fill both inputs. The Technique’s sequence role is what the sequence checks. Both target the opponent’s Active Fighter when the hit resolves. Tag, Call Out, and `[Tag out]` that resolve before the hit change who that is, so the hit lands on the new Active Fighter. Shift is what aims that hit at a chosen Fighter instead. When more than one Shift aims that hit, the last one played is the aim that stays.

A Technique line prints the color the first input asks for, then the second input (`Yellow Kick + Light:`). When the Technique asks for no color, that color is a color the Active Fighter prints. It is not a movement identity.

Ryu Form’s Replace writes Form onto a card in your hand for the rest of the match. Low Blow writes Power Grab onto a card in your hand. Form opens the sequence when you use a card with that identity and the sequence is still open. A starter is still illegal once the sequence is in combo.

Declaring a card as a hit spends that face identity for another hit in this sequence. Declaring a Technique spends that Technique. The two cards leave your hand. A Technique can still use cards whose identity already hit, as long as that Technique itself has not been used.

A starter or extender that hits and does not end the sequence adds 1 to your combo and sets the sequence to combo. You stay the Aggressor. A starter that hits Ryu while he is the Active Fighter deals half that Strike, rounded down, on every turn he is Active, including each time he tags in. An extender or a finisher that hits him deals its full Strike. When your Active Fighter is a Grappler, that Grappler’s first Starter of the turn against that Ryu does not hit: it deals no damage, grants no Meter, and leaves the sequence open. The card you use can name another Fighter as the source. The next Starter hits at half damage and enters combo. Each later turn Ryu is Active asks for those two Starters again. When your Active Fighter is not a Grappler, one Starter hits him and enters combo.

Grab hits Magnus executes, and Techniques Magnus executes, deal +1 damage. A Grab hit is a card that prints Grab, or a card whose rewritten face is a grab face. A Technique whose first card is a Grab still deals that +1 once. The +1 is part of the damage when the hit conducts, including when an EX card replaced that hit. A negated or whiffed action still deals no damage. When the opponent starts a sequence with a light punch or a light kick, Magnus deals +2 damage on his next attack on his next turn. That next attack can be a card hit, a Technique, or a hit Assist he is the source of, including damage an EX card substituted onto it. The +2 stacks with the +1 when that attack is a grab hit or a Technique. A later light punch or light kick starter before he spends it keeps the bonus at +2 for the following turn. The +2 does nothing on the turn the opponent opened. If he does not attack on the turn it is available, it expires. A defeated Magnus does not gain it. Ryu’s half-damage starters and the Grappler’s first-starter whiff are unchanged.

When Vega is your Active Fighter and an opponent’s effect would end your sequence, you start a new sequence if you can still declare a starter. The sequence is open and your combo is 0. You stay the active player. Hits and Techniques you already used stay spent, including the hit they stopped. That hit deals no damage. Meter you already gained stays. The next hit must be a starter. An extender or a finisher is illegal until that starter hits. A starter identity or Technique you already used is illegal. If no starter is left, the turn is handed over. This does not apply while Vega is Reserve, or after she is defeated. Your own finisher, and your choice to end the sequence, still hand the turn over.

A finisher ends the sequence. You may also end the sequence yourself. Ending a sequence hands the turn to the opponent, unless an extra actions phase is waiting. Then the sequence still ends, and you take that extra actions phase instead of handing the turn over. Whether every other sequence end is a different operation from ending a turn is not decided. Until it is, every other end is that one handoff.

A sequence steal is different. It happens only when a starter Attack wins a clash against a Throw. The turn passes to the thief. The turn number goes up. The thief does not draw. The thief is the Aggressor. The winning starter is the stolen sequence’s starter, and the thief continues with cards still in hand. When that stolen sequence ends, the ordinary turn pass runs, and the player who receives the turn draws up to 5. The thief does not draw at that second pass. A Brace win, or a starter that wins against an Attack, does not steal.

You may replace a hit you just declared with an EX card, as section 13 describes. The replaced hit does not deal its own Strike. If it is not negated, it still counts as the sequence role it was declared as. A finisher still ends the sequence.

Defeating a Fighter clears that owner’s combo. A starter or extender that caused the defeat still enters combo, and the player who hit stays the Aggressor. A finisher that caused the defeat still ends the sequence and hands the turn to the opponent. The Active-Fighter replacement in section 3 still applies.

## 8. Tag

Tag is your action during actions, at most once per turn. It is legal in an opening window or a closing window.

The opening window is before any card hit, Technique, Assist, card play, or sequence end. The closing window is while you are the Aggressor and the sequence is in combo. A Chain, a pending decision, a second Tag, or a finisher already resolved this turn closes both windows.

The chosen Fighter must be a living Reserve and must not be locked from Tagging in. Your Active Fighter must not be defeated. Tag enters the Chain. If it resolves and is not negated, that Reserve becomes Active, the previous Active becomes Reserve, and your combo becomes 0. Meter is not spent. A Tag declared in the closing window ends the turn after the switch.

`[Tag out]` is different. It asks the opponent to choose a living Reserve to become their Active Fighter. It does not spend Tag or Meter. If that effect says the Fighter who left cannot Tag in, that Fighter cannot Tag in on the controller’s next turn. The lock ends when that turn ends. No living Reserve: nothing happens. A Fighter who is already defeated is not the target.

## 9. Assist

Assist names one of your Fighters who is not Active. That Fighter may be defeated. The Active Fighter cannot Assist. Each such Fighter can Assist once per turn.

A hit Assist is legal on your turn during actions, while you are the Aggressor, and only when that hit’s sequence role fits. It is not legal while answering a Chain. Vega Cross is an extender: light punch, `[Strike 1]`. Ryu Seal is a finisher: medium punch, `[Strike 2]`. The hit aims at the opponent’s Active Fighter. It deals that Strike, counts for combo, and grants Meter from its strength. A finisher ends the sequence, so the turn is handed to the opponent. A finisher and an extender are legal only in combo, with no Chain open. Tag on this turn leaves those roles as they are.

An Assist that is not a hit can be declared on your turn, or while you have priority and an opponent’s sequence hit or Technique is on the Chain. Magnus Wall is that kind. Its print is `When attacked: [Redirect 4] to this fighter.` `[Redirect 4]` sends 4 of the next attack damage in that Chain to Magnus. A hit and a Technique both count. Damage above 4 stays on the Fighter who was hit. The redirect ends when that Chain ends.

## 10. The Chain

A card hit, a Technique, a hit Assist, Tag, a Response, and a Modify wait on the Chain before they take effect. The Chain is a stack. The last object added is the top.

The player who added the object acts first. That player may add another legal object or pass. A pass gives priority to the opponent. Two passes in a row, with nothing added between them, resolve the Chain from the top down. No new window opens between objects.

While the Chain is waiting, the player with priority may pass, play a Response, play a Modify that names what it changes, declare an Assist that is not a hit, or play an EX card when section 13 says that play is legal. A card hit, a Technique from two hand cards, ending the sequence, and Tag are not legal then. Clash uses this same window.

A clash may open on a waiting sequence hit or Technique. The hit is face up. A punch or kick card hit is Attack unless the card prints Throw. Grab is printed on the card. A plain Grab hit prints Grab and does not print Throw. Defense answers that Grab even when the hit’s combat role is Attack. Low Blow prints Grab. A Technique uses its printed combat role. Throw is printed on the card or Technique. Collar Tie and Crushing Throw print Throw. Power Grab Throw prints Throw. Shoulder Toss, Leg Catch, and Close Toss print Throw. Rolling Throw and Close Throw print Throw. Any Fighter can commit a Throw card. Magnus prints red and yellow. Collar Tie asks for red or yellow. Parry and Brace are Defense when committed to a clash. Counter is not Defense. A card played for its effect declares no combat role.

The defender may pass. Two passes resolve the hit as today, including Meter gain, combo, Ryu, Magnus, and Vega.

The defender with priority may commit a matching hand card and pay that card’s clash cost. Defense answers Attack and answers a plain Grab. A starter Attack answers Throw. The attacker may then answer once. That answer may be a matching card, or a second card played beside the hit already declared, so the two cards become a Technique. Completing a Technique is that player’s one clash answer. The waiting hit card may fill either Technique input if it qualifies, even though it is already in the graveyard. The second card comes from hand. The same color and class matching applies. The Active Fighter, the attack ban, an unused Technique, and a legal sequence role still apply. From open, the Technique must be a starter. From combo, it must be an extender or a finisher. Power Grab Throw is a finisher, so it cannot complete while the sequence is open. Collar Tie is a starter Throw, so a red or yellow heavy card plus a kick can complete it while the sequence is open, and it beats Brace.

Each player answers at most once in one clash. Defense beats Attack. A starter Attack beats Throw. Throw beats Defense. The loser deals no clash damage and grants no sequence Meter. A winning Brace stops the clash damage and does not end the sequence. A winning Parry ends the sequence the way Parry does today. A winning Throw conducts that Technique. Playing Parry or Brace as a Response is still legal when you are not using the clash commit.

One clash may open on each hit. There is no once-per-sequence cap. Clash cost is the limit.

A Response is legal only when an opponent’s object is on the Chain and is not already negated. `[Counter]` negates the top card. It does not negate a hit, and it does not end the sequence. It is also not legal when the top object is an EX card. `[Parry]` negates a hit that would damage your Fighter, including a hit an EX card replaced, and leaves you offensive. It ends the sequence, so the turn is handed to the opponent, unless an extra actions phase is waiting. When Vega is the Active Fighter of the sequence and she can still declare a starter, that handoff starts a new sequence instead, as section 7 describes. `[Block N]` uses the same target. Brace is `[Block 2]`. It lowers the next damage by N. It does not cancel the hit. Other Responses and Modifies are unchanged.

A card’s Meter is spent when you play it, and only if that play is legal. A hit’s Meter is spent when the hit resolves and is not negated. A hit an EX card replaced does not spend or grant that hit Meter. Meter spent on the EX card is not returned if the hit is later negated.

A one-shot card leaves your hand for the graveyard when you play it. A Moveset stays in hand until it resolves, then attaches to the Fighter. A negated object does not apply its effects. A negated hit does not add combo.

## 11. Damage

Damage is applied in this order:

1. `[Redirect N]` on a living ally takes up to N of this attack damage, when this damage is a hit or a Technique in the Chain where that redirect was armed. That ally takes that much. The rest stays here. The redirect is then spent.
2. Bonus damage on the next hit is added once.
3. `[Block N]` is subtracted once. A standing reduction on taking damage lowers damage. It does not cancel the hit.
4. What remains is added to the Fighter’s damage. The Fighter is defeated when damage reaches that Fighter’s life.

`[Parry]` cancels the waiting hit before this damage is applied.

## 12. Cards

A draw is not attached to a Fighter, and a draw does not happen again and again without a restriction or a condition. An attached draw is acceptable as part of a Technique or an Assist, and also when it has a restriction, such as draw 2 and discard 1, or pay Meter to draw that many cards. Those amounts are examples.

Anchor is a Modify you play on your turn. When it resolves, choose one: `[Draw 2]; [Discard 1]`. Or spend 4 Meter: `[Draw 3]; [Discard 1]`. You draw first, then you choose the card you discard. The 4 Meter is spent when you choose that option. If you have less than 4 Meter, you draw 2 and discard 1.

## 13. EX

EX is a Modify you play on a hit you just declared, while you still have priority and that hit is the top of the Chain. You have not passed yet, and that hit is still the top object. The hit is yours, it is not negated, and it matches that card. After you pass, or after anything else is added above the hit, that EX card is illegal. It uses the priority you already have.

The card names one Fighter. That Fighter must be your Active Fighter. The hit you replace must be that Fighter’s, and it must match the card: role, strike, and strength. Another Fighter’s hit does not qualify, even when the named Fighter is the one in front. The deck limit in section 2 is separate from this.

Playing it spends its Meter, then puts the EX card on the Chain above the hit. You keep priority. The hit’s printed Strike does not happen. If the hit is a finisher, the sequence still ends. Shift cannot aim that hit. That play is illegal, and the hit stays where it was.

`[Parry]` can still negate that hit. If it does, the EX card’s effect does not happen. The Meter you spent stays spent. `[Counter]` is illegal while an EX card is the top of the Chain. Counter remains illegal against a hit.

**Crushing Throw** is Magnus’s EX card. It costs 8 Meter. Magnus must be your Active Fighter, and the hit must be Magnus’s heavy punch finisher. The printed Strike is replaced by `[Strike 6]`, then you `[Draw 2]`, then `[Strike 2]` for each of those newly drawn cards that prints Grab. Then Magnus cannot attack on your next turn.

That ban is your next turn. An extra actions phase on this turn is still this turn, so Magnus can still attack during it. On the banned turn, Magnus cannot use a card hit, a Technique, or a hit Assist. You can still play Responses. Magnus can still use a non-hit Assist. You can still Tag. Your other Fighters can still attack. If the hit was negated, the ban does not start.

**Air Launcher** is Vega’s EX card. It costs 8 Meter. Vega must be your Active Fighter, and the hit must be Vega’s kick finisher of any strength. The printed Strike is replaced by `[Strike 3]`. Then you `[Draw 3]` and take one extra actions phase.

The sequence still ends, because the hit was a finisher. When it would hand the turn over, you stay the active player and start that extra actions phase. The turn number stays, and you do not draw for a new turn. One Air Launcher gives one extra phase. Playing it again on a later sequence can give another. Choosing to end the turn does not spend a stored extra phase. The extra phase is not a new turn. If the hit was negated, you do not get the phase.

Tag Skirmish includes one copy of each of these cards.

## 14. What this rulebook is not

There is no attribute pile, no turn-pool symbols, no Shield resource, no Ritual, and no Overload. Range and Reposition are not used. Dodge is not a current effect. Empower, Pierce, Desynthesize, Convert, and attribute-only verbs are not current print.
