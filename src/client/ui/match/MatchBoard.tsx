import { useEffect, useMemo, useRef, useState } from "react";
import {
  basicAttackOf,
  canAbsorbSymbol,
  canResolvePlayEffects,
  getCard,
  getCreatureDefinition,
  hasPlayableEffect,
  isAttributeSymbol,
  legalModifyPlays,
  isEnabledHandReaction,
  isLegalExPlay,
  isUnabsorbedPoolSymbol,
  hasLegalReactionOffer,
  legalCreaturesForFilter,
  legalTargetsFor,
  TURN_PHASE_ORDER,
  type CardInstance,
  type CardInstanceId,
  type CreatureId,
  type CreatureState,
  type TurnPhase,
} from "@server";
import { MATCH_P1, MATCH_P2, useMatchStore } from "@client/store/matchStore";
import { autoPassPriorityAction } from "@client/store/autoPassPriority";
import { useDeckStore } from "@client/store/deckStore";
import { PROTOTYPE_SAVED_DECK_ID, validateSavedDeck } from "@client/decks";
import { actingPlayerIdOf, localSeatCanAct, localSeatIsPendingChooser, seatedAction } from "./seatGate";
import { AttackArrowOverlay } from "./board/AttackArrowOverlay";
import { MatchTable } from "./board/MatchTable";
import { isTagSkirmishMatch } from "./board/tagAssistLegality";
import { ErrorSnackbar } from "./board/ErrorSnackbar";
import { ClashOfferBar } from "./board/ClashOfferBar";
import { HandStrip } from "./board/HandStrip";
import { ModifyPlayPrompt } from "./board/ModifyPlayPrompt";
import { MatchNotReady } from "./board/MatchNotReady";
import { SpectatorSeatDock } from "./board/SpectatorSeatDock";
import { SymbolPool } from "./board/SymbolPool";
import { ZoneDocks } from "./board/ZoneDocks";
import { collectAttackArrows, creatureHasArmedAttack } from "./intents/attack";
import { clashCommitAction, clashCompleteTechniqueAction } from "./intents/clashOffers";
import { hintFor } from "./intents/hintFor";
import { immediateMovesetChoice, playActionFromModifyChoice } from "./intents/modifyPlay";
import { selectedHandCardId, type Intent } from "./intents/types";
import { ChooseAttributeTokensModal } from "./modals/ChooseAttributeTokensModal";
import { ChooseCreatureModal } from "./modals/ChooseCreatureModal";
import { ChooseEquipmentModal } from "./modals/ChooseEquipmentModal";
import { ChooseOverloadModal } from "./modals/ChooseOverloadModal";
import { ChoosePoolSymbolModal } from "./modals/ChoosePoolSymbolModal";
import { ChooseRitualModal } from "./modals/ChooseRitualModal";
import { ChooseBounceCardModal } from "./modals/ChooseBounceCardModal";
import { ChooseSilenceHostModal } from "./modals/ChooseSilenceHostModal";
import { ConvertSymbolsModal } from "./modals/ConvertSymbolsModal";
import { CopyPoolSymbolModal } from "./modals/CopyPoolSymbolModal";
import { DarkPactModal } from "./modals/DarkPactModal";
import { DiscardModal } from "./modals/DiscardModal";
import { LookTopDeckModal } from "./modals/LookTopDeckModal";
import { MindControlModal } from "./modals/MindControlModal";
import { OptionalBonusAttackModal } from "./modals/OptionalBonusAttackModal";
import { PeekDeckModal } from "./modals/PeekDeckModal";
import { ChooseEffectModePrompt } from "./modals/ChooseEffectModePrompt";
import { ReplaceKoActivePrompt } from "./modals/ReplaceKoActivePrompt";
import { TagOutPrompt } from "./modals/TagOutPrompt";
import { ReplayGraveyardModal } from "./modals/ReplayGraveyardModal";
import { SearchPanel } from "./modals/SearchPanel";
import { SplitDamageModal } from "./modals/SplitDamageModal";
import { WaitingBanner } from "./modals/WaitingBanner";
import { btnClass } from "./styles";
import { ChainLinkHover } from "./tooltips/decisionSource";

export function MatchBoard() {
  const state = useMatchStore((s) => s.state);
  const lastError = useMatchStore((s) => s.lastError);
  const seed = useMatchStore((s) => s.seed);
  const dispatch = useMatchStore((s) => s.dispatch);
  const clearError = useMatchStore((s) => s.clearError);
  const newMatch = useMatchStore((s) => s.newMatch);
  const p1DeckId = useMatchStore((s) => s.p1DeckId);
  const p2DeckId = useMatchStore((s) => s.p2DeckId);
  const setMatchDecks = useMatchStore((s) => s.setMatchDecks);
  const mode = useMatchStore((s) => s.mode);
  const localPlayerId = useMatchStore((s) => s.localPlayerId);
  const roomCode = useMatchStore((s) => s.roomCode);
  const connectionStatus = useMatchStore((s) => s.connectionStatus);
  const onlineReady = useMatchStore((s) => s.onlineReady);
  const leaveOnline = useMatchStore((s) => s.leaveOnline);
  const requestResync = useMatchStore((s) => s.requestResync);
  const setView = useMatchStore((s) => s.setView);
  const playBlockReason = useMatchStore((s) => s.playBlockReason);
  const decks = useDeckStore((s) => s.decks);
  const refreshDecks = useDeckStore((s) => s.refresh);

  useEffect(() => {
    refreshDecks();
  }, [refreshDecks]);

  const [intent, setIntent] = useState<Intent>({ kind: "idle" });
  const [searchPick, setSearchPick] = useState<readonly CardInstanceId[]>([]);
  const [handCollapsed, setHandCollapsed] = useState(false);
  const [autoPassHint, setAutoPassHint] = useState<string | null>(null);

  const activeId = state.activePlayerId;
  const finished = state.status === "finished";
  const pending = state.pendingDecision;
  const phase = state.phase;
  const isOnline = mode !== "local";
  const isSpectator = isOnline && localPlayerId === null;
  const actingId = actingPlayerIdOf(state);
  const canAct = localSeatCanAct(isOnline, localPlayerId, state);
  const isPendingChooser = localSeatIsPendingChooser(isOnline, localPlayerId, state);
  /** Hide priority chrome while the seat has nothing to Respond with (auto-pass). */
  const reactionPriorityLive =
    pending?.type === "reaction-priority" &&
    hasLegalReactionOffer(state, pending.priorityPlayerId);
  /** Bottom dock shows this seat's hand/pool — local seat online, priority/active in hotseat. Spectators see both. */
  const dockPlayerId = localPlayerId !== null ? localPlayerId : actingId;
  const modifyPlay = intent.kind === "play" ? state.cards[intent.cardInstanceId] : undefined;
  const modifyDef = modifyPlay !== undefined ? getCard(modifyPlay.cardId) : undefined;
  const modifyChoices =
    modifyDef?.modifySubject !== undefined ? legalModifyPlays(state, actingId, modifyDef) : [];

  const canStartNewMatch = useMemo(() => {
    const p1 = decks.find((deck) => deck.id === p1DeckId);
    const p2 = decks.find((deck) => deck.id === p2DeckId);
    if (p1 === undefined || p2 === undefined) return false;
    return validateSavedDeck(p1).ok && validateSavedDeck(p2).ok;
  }, [decks, p1DeckId, p2DeckId]);

  useEffect(() => {
    setIntent({ kind: "idle" });
    setSearchPick([]);
  }, [activeId, phase, state.turn, state.matchId]);

  useEffect(() => {
    setSearchPick([]);
  }, [pending?.type]);

  useEffect(() => {
    if (lastError === null) return;
    const id = window.setTimeout(() => clearError(), 5000);
    return () => window.clearTimeout(id);
  }, [lastError, clearError]);

  const hint = useMemo(
    () => hintFor(intent, state, isPendingChooser),
    [intent, state, isPendingChooser],
  );
  const attackArrows = useMemo(() => collectAttackArrows(state, intent), [state, intent]);
  const clearIntent = () => setIntent({ kind: "idle" });

  const tryDispatch = (action: Parameters<typeof dispatch>[0]): boolean => {
    const ok = dispatch(seatedAction(localPlayerId, action));
    if (ok) clearIntent();
    return ok;
  };

  /** Auto-pass empty reaction windows for the local acting seat. */
  const autoPassedKey = useRef<string | null>(null);
  useEffect(() => {
    if (finished) return;
    if (!onlineReady) return;
    if (pending?.type !== "reaction-priority") return;
    const action = autoPassPriorityAction({
      state,
      mode,
      localPlayerId,
      canAct,
    });
    if (action === null) return;
    const key = `${state.matchId}:${action.playerId}:${state.chainStack.map((link) => link.id).join(",")}:${String(pending.consecutivePasses)}`;
    if (autoPassedKey.current === key) return;
    autoPassedKey.current = key;
    dispatch(action);
    setAutoPassHint("No legal response — passed");
  }, [
    finished,
    isOnline,
    onlineReady,
    pending,
    state,
    mode,
    localPlayerId,
    canAct,
    dispatch,
  ]);

  useEffect(() => {
    if (autoPassHint === null) return;
    const id = window.setTimeout(() => setAutoPassHint(null), 2500);
    return () => window.clearTimeout(id);
  }, [autoPassHint]);

  useEffect(() => {
    if (intent.kind !== "absorb") return;
    const symbol = state.symbols[intent.symbolId];
    if (symbol === undefined || !isUnabsorbedPoolSymbol(symbol)) {
      setIntent({ kind: "idle" });
    }
  }, [intent, state.symbols]);

  const goToPhase = (target: TurnPhase) => {
    if (!canAct || finished || pending !== null) return;
    const from = TURN_PHASE_ORDER.indexOf(phase);
    const to = TURN_PHASE_ORDER.indexOf(target);
    if (to <= from) return;
    for (let step = from; step < to; step += 1) {
      if (!tryDispatch({ type: "ADVANCE_PHASE", playerId: activeId })) break;
    }
  };

  const endTurn = () => {
    if (!canAct || finished || pending !== null) return;
    tryDispatch({ type: "END_TURN", playerId: activeId });
  };

  const onCreatureClick = (creature: CreatureState) => {
    if (finished) return;

    if (pending?.type === "choose-creature") {
      if (localPlayerId !== null && localPlayerId !== pending.controllerId) return;
      const legal = legalCreaturesForFilter(
        state,
        pending.controllerId,
        pending.filter,
        pending.deferred.sourceCreatureId,
      );
      if (!legal.includes(creature.id)) return;
      tryDispatch({
        type: "RESOLVE_CHOOSE_CREATURE",
        playerId: pending.controllerId,
        creatureId: creature.id,
      });
      return;
    }

    if (pending?.type === "optional-bonus-attack") {
      if (localPlayerId !== null && localPlayerId !== pending.controllerId) return;
      const attacker = state.creatures[pending.creatureId];
      if (attacker === undefined) return;
      const def = getCreatureDefinition(attacker.definitionId);
      const basic = def !== undefined ? basicAttackOf(def) : undefined;
      if (basic === undefined) return;
      if (!legalTargetsFor(state, pending.creatureId, basic).includes(creature.id)) return;
      tryDispatch({
        type: "RESOLVE_OPTIONAL_BONUS_ATTACK",
        playerId: pending.controllerId,
        accept: true,
        attackId: basic.id,
        targetId: creature.id,
      });
      return;
    }

    if (pending !== null) return;
    if (!canAct) return;

    if (intent.kind === "absorb" && phase === "actions" && creature.ownerId === activeId) {
      const pip = state.symbols[intent.symbolId];
      // Attribute pips bank on select; only Shield still needs a creature target.
      if (pip === undefined || isAttributeSymbol(pip.symbol)) return;
      if (!canAbsorbSymbol(state, activeId, intent.symbolId, creature.id)) return;
      tryDispatch({
        type: "ABSORB_SYMBOL",
        playerId: activeId,
        creatureId: creature.id,
        symbolId: intent.symbolId,
      });
      return;
    }

    if (intent.kind === "attack" && phase === "actions") {
      if (intent.attackId === undefined) {
        if (creature.ownerId !== activeId) return;
        if (!creatureHasArmedAttack(state, creature)) return;
        setIntent({ kind: "attack", attackerId: creature.id });
        return;
      }
      tryDispatch({
        type: "ATTACK",
        playerId: activeId,
        attackerId: intent.attackerId,
        attackId: intent.attackId,
        targetId: creature.id,
      });
      return;
    }

    if (intent.kind === "play" && phase === "actions") {
      const instance = state.cards[intent.cardInstanceId];
      const def = instance !== undefined ? getCard(instance.cardId) : undefined;
      if (def?.equipment !== undefined || def?.effect !== undefined) {
        tryDispatch({
          type: "PLAY_CARD",
          playerId: activeId,
          cardInstanceId: intent.cardInstanceId,
          declaredTargetCreatureId: creature.id,
        });
      }
      return;
    }

    if (phase === "actions" && creature.ownerId === activeId) {
      if (!creatureHasArmedAttack(state, creature)) return;
      setIntent({ kind: "attack", attackerId: creature.id });
    }
  };

  const offerModify = (playerId: typeof actingId, card: CardInstance): boolean => {
    const def = getCard(card.cardId);
    if (def?.modifySubject === undefined) return false;
    const plays = legalModifyPlays(state, playerId, def);
    if (plays.length === 0) return false;
    const immediate = immediateMovesetChoice(def, plays);
    if (immediate !== null) {
      tryDispatch(playActionFromModifyChoice(playerId, card.id, immediate));
    } else {
      setIntent({ kind: "play", cardInstanceId: card.id });
    }
    return true;
  };

  const beginPlay = (card: CardInstance) => {
    if (!canAct) return;
    if (finished) return;

    // Respond during a reaction chain with a hand Reaction.
    if (pending?.type === "reaction-priority") {
      if (card.ownerId !== actingId) return;
      if (localPlayerId !== null && localPlayerId !== pending.priorityPlayerId) return;
      if (offerModify(actingId, card)) return;
      const def = getCard(card.cardId);
      if (def !== undefined && isLegalExPlay(state, actingId, def)) {
        tryDispatch({ type: "PLAY_CARD", playerId: actingId, cardInstanceId: card.id });
        return;
      }
      if (def === undefined || !isEnabledHandReaction(state, actingId, def)) return;
      tryDispatch({ type: "PLAY_CARD", playerId: actingId, cardInstanceId: card.id });
      return;
    }

    if (card.ownerId !== activeId || pending !== null || phase !== "actions") return;
    const def = getCard(card.cardId);
    if (def === undefined || !hasPlayableEffect(def)) return;
    if (def.modifySubject !== undefined) {
      offerModify(activeId, card);
      return;
    }
    if (!canResolvePlayEffects(state, activeId, def)) return;

    if (def.ritual !== undefined) {
      tryDispatch({ type: "PLAY_CARD", playerId: activeId, cardInstanceId: card.id });
      return;
    }

    if (def.overload !== undefined || def.equipment !== undefined) {
      setIntent({ kind: "play", cardInstanceId: card.id });
      return;
    }

    if (def.effect !== undefined) {
      const needsTarget = def.effect.effects.some(
        (effect) =>
          "target" in effect &&
          typeof effect.target === "object" &&
          effect.target.kind === "declared-target",
      );
      if (needsTarget) {
        setIntent({ kind: "play", cardInstanceId: card.id });
        return;
      }
      tryDispatch({ type: "PLAY_CARD", playerId: activeId, cardInstanceId: card.id });
    }
  };

  const passPriority = () => {
    if (finished || pending?.type !== "reaction-priority") return;
    if (!canAct) return;
    tryDispatch({ type: "PASS_PRIORITY", playerId: actingId });
  };

  const winnerLabel =
    finished && state.winner !== null
      ? `${state.winner} wins`
      : finished
        ? "Match finished"
        : null;

  const tagSkirmish = isTagSkirmishMatch(state);

  const onTagReserve = (reserveCreatureId: CreatureId) => {
    tryDispatch({ type: "TAG", playerId: activeId, reserveCreatureId });
  };

  const onAssistReserve = (reserveCreatureId: CreatureId) => {
    if (isSpectator) return;
    tryDispatch({ type: "ASSIST", playerId: actingId, reserveCreatureId });
  };

  const canEndSequence =
    canAct &&
    state.phase === "actions" &&
    state.pendingDecision === null &&
    state.offensiveState === "combo" &&
    state.aggressorPlayerId === actingId;

  const onEndSequence = () => {
    tryDispatch({ type: "END_SEQUENCE", playerId: actingId });
  };

  const onUseCardHit = (cardInstanceId: CardInstanceId, sourceCreatureId: CreatureId) => {
    tryDispatch({ type: "USE_CARD_HIT", playerId: actingId, cardInstanceId, sourceCreatureId });
  };

  const onUseTechnique = (
    creatureId: CreatureId,
    techniqueId: string,
    primaryCardInstanceId: CardInstanceId,
    secondaryCardInstanceId: CardInstanceId,
  ) => {
    tryDispatch({
      type: "USE_TECHNIQUE",
      playerId: actingId,
      creatureId,
      techniqueId,
      primaryCardInstanceId,
      secondaryCardInstanceId,
    });
  };

  const localDeckId = mode === "host" ? p1DeckId : mode === "client" ? p2DeckId : null;
  const localDeckName =
    localDeckId !== null
      ? (decks.find((deck) => deck.id === localDeckId)?.name ?? localDeckId)
      : null;

  if (!onlineReady) {
    return (
      <MatchNotReady
        mode={mode}
        roomCode={roomCode}
        connectionStatus={connectionStatus}
        localDeckName={localDeckName}
        onLobby={() => setView("lobby")}
        onLeave={leaveOnline}
      />
    );
  }

  return (
    <div className={`relative mx-auto flex max-w-5xl flex-col gap-4 px-4 pt-28 sm:px-6 ${isSpectator ? "pb-[28rem] sm:pb-[32rem]" : "pb-96 sm:pb-[18rem]"}`}>
      <ErrorSnackbar error={lastError} onDismiss={clearError} />

      <div className="fixed inset-x-0 top-14 z-40 border-b border-stone-800/80 bg-[var(--felt-deep)]/95 shadow-lg shadow-black/30 backdrop-blur" data-match-top-bar>
        <div className="mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl leading-none text-[var(--ink)] sm:text-3xl">
              {isOnline
                ? isSpectator
                  ? mode === "host"
                    ? "Observing (host)"
                    : "Observing"
                  : mode === "host"
                    ? "Host match"
                    : "Online match"
                : localPlayerId !== null
                  ? "Play vs AI"
                  : "Local match"}
            </h1>
            <p className="mt-1 text-xs text-[var(--ink-muted)] sm:text-sm">
              {isOnline ? (
                <>
                  Room <span className="font-mono text-[var(--accent)]">{roomCode}</span>
                  {" · "}
                  {connectionStatus}
                  {" · you "}
                  <span className="text-[var(--accent)]">
                    {isSpectator ? "spectator" : localPlayerId}
                  </span>
                </>
              ) : (
                <>{localPlayerId !== null ? "Vs AI" : "Hotseat"}</>
              )}
              {" · seed "}
              {seed} · turn {state.turn} · phase{" "}
              <span className="text-[var(--accent)]">{phase}</span> · active{" "}
              <span className="text-[var(--accent)]">{activeId}</span>
              {reactionPriorityLive ? (
                <>
                  {" · priority "}
                  <span className="text-[var(--accent)]">{pending.priorityPlayerId}</span>
                </>
              ) : null}
              {isSpectator ? " · observing" : !canAct && localPlayerId !== null ? " · waiting for opponent" : null}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {!isOnline && (
              <>
                <label className="flex flex-col gap-0.5 text-[0.65rem] uppercase tracking-wide text-stone-500">
                  P1 deck
                  <select
                    className="rounded border border-stone-700 bg-stone-950 px-2 py-1.5 text-sm normal-case tracking-normal text-stone-200"
                    value={p1DeckId}
                    onChange={(event) => setMatchDecks(event.target.value, p2DeckId)}
                  >
                    {decks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name}
                        {validateSavedDeck(deck).ok ? "" : " (illegal)"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-0.5 text-[0.65rem] uppercase tracking-wide text-stone-500">
                  P2 deck
                  <select
                    className="rounded border border-stone-700 bg-stone-950 px-2 py-1.5 text-sm normal-case tracking-normal text-stone-200"
                    value={p2DeckId}
                    onChange={(event) => setMatchDecks(p1DeckId, event.target.value)}
                  >
                    {decks.map((deck) => (
                      <option key={deck.id} value={deck.id}>
                        {deck.name}
                        {validateSavedDeck(deck).ok ? "" : " (illegal)"}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={btnClass}
                  disabled={!canStartNewMatch}
                  title={
                    canStartNewMatch
                      ? "Start a new local match"
                      : (playBlockReason ?? "Both decks must be legal")
                  }
                  onClick={() =>
                    newMatch(
                      undefined,
                      p1DeckId || PROTOTYPE_SAVED_DECK_ID,
                      p2DeckId || PROTOTYPE_SAVED_DECK_ID,
                    )
                  }
                >
                  New match
                </button>
                {playBlockReason !== null && (
                  <p className="basis-full text-xs text-red-300">{playBlockReason}</p>
                )}
              </>
            )}
            {isOnline && (
              <>
                <button type="button" className={btnClass} onClick={() => setView("lobby")}>
                  Lobby
                </button>
                <button type="button" className={btnClass} onClick={() => leaveOnline()}>
                  Leave
                </button>
                {mode === "client" && (
                  <button type="button" className={btnClass} onClick={() => requestResync()}>
                    Resync
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {winnerLabel !== null && (
        <p className="rounded border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-amber-100">
          {winnerLabel}
        </p>
      )}

      <p className="text-sm text-[var(--ink-muted)]">{hint}</p>
      {autoPassHint !== null && (
        <p className="text-xs text-amber-200/80">{autoPassHint}</p>
      )}

      {pending?.type === "search-deck" && isPendingChooser && (
        <SearchPanel
          state={state}
          amount={pending.amount}
          pick={searchPick}
          mode="deck"
          onToggle={(id) =>
            setSearchPick((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          onConfirm={() => {
            if (pending === null || pending.type !== "search-deck") return;
            tryDispatch({
              type: "RESOLVE_SEARCH",
              playerId: pending.controllerId,
              cardInstanceIds: searchPick.slice(0, pending.amount),
            });
            setSearchPick([]);
          }}
        />
      )}
      {pending?.type === "search-deck" && !isPendingChooser && (
        <WaitingBanner>Opponent is searching their deck.</WaitingBanner>
      )}

      {pending?.type === "search-graveyard" && isPendingChooser && (
        <SearchPanel
          state={state}
          amount={pending.amount}
          pick={searchPick}
          mode="graveyard"
          onToggle={(id) =>
            setSearchPick((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          onConfirm={() => {
            if (pending === null || pending.type !== "search-graveyard") return;
            tryDispatch({
              type: "RESOLVE_SEARCH",
              playerId: pending.controllerId,
              cardInstanceIds: searchPick.slice(0, pending.amount),
            });
            setSearchPick([]);
          }}
        />
      )}
      {pending?.type === "search-graveyard" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing cards from their graveyard.</WaitingBanner>
      )}

      {pending?.type === "discard-cards" && isPendingChooser && (
        <DiscardModal
          state={state}
          amount={pending.amount}
          pick={searchPick}
          optional={pending.optional === true}
          onToggle={(id) =>
            setSearchPick((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            )
          }
          onConfirm={() => {
            if (pending === null || pending.type !== "discard-cards") return;
            tryDispatch({
              type: "RESOLVE_DISCARD",
              playerId: pending.controllerId,
              cardInstanceIds: searchPick.slice(0, pending.amount),
            });
            setSearchPick([]);
          }}
          {...(pending.optional === true
            ? {
                onDecline: () => {
                  tryDispatch({
                    type: "RESOLVE_DISCARD",
                    playerId: pending.controllerId,
                    cardInstanceIds: [],
                  });
                  setSearchPick([]);
                },
              }
            : {})}
        />
      )}
      {pending?.type === "discard-cards" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing cards to discard.</WaitingBanner>
      )}

      {pending?.type === "choose-creature" && isPendingChooser && (
        <ChooseCreatureModal
          state={state}
          filter={pending.filter}
          controllerId={pending.controllerId}
          sourceCreatureId={pending.deferred.sourceCreatureId}
          optional={pending.optional === true}
          onPick={(creatureId) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_CREATURE",
              playerId: pending.controllerId,
              creatureId,
            })
          }
        />
      )}
      {pending?.type === "choose-creature" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing a creature.</WaitingBanner>
      )}

      {pending?.type === "choose-ritual" && isPendingChooser && (
        <ChooseRitualModal
          state={state}
          filter={pending.filter}
          controllerId={pending.controllerId}
          onPick={(cardInstanceId) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_RITUAL",
              playerId: pending.controllerId,
              cardInstanceId,
            })
          }
        />
      )}
      {pending?.type === "choose-ritual" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing a ritual.</WaitingBanner>
      )}

      {pending?.type === "choose-equipment" && isPendingChooser && (
        <ChooseEquipmentModal
          state={state}
          creatureId={pending.creatureId}
          controllerId={pending.controllerId}
          filter={pending.filter === "opponent" ? "opponent" : "creature"}
          onPick={(cardInstanceId) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_EQUIPMENT",
              playerId: pending.controllerId,
              cardInstanceId,
            })
          }
        />
      )}
      {pending?.type === "choose-equipment" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing equipment to destroy.</WaitingBanner>
      )}

      {pending?.type === "choose-overload" && isPendingChooser && (
        <ChooseOverloadModal
          state={state}
          filter={pending.filter}
          controllerId={pending.controllerId}
          onPick={(cardInstanceId) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_OVERLOAD",
              playerId: pending.controllerId,
              cardInstanceId,
            })
          }
        />
      )}
      {pending?.type === "choose-overload" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing an overload.</WaitingBanner>
      )}

      {pending?.type === "choose-attribute-tokens" && isPendingChooser && (
        <ChooseAttributeTokensModal
          state={state}
          pending={pending}
          onConfirm={(discarded) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_ATTRIBUTE_TOKENS",
              playerId: pending.controllerId,
              discarded,
            })
          }
        />
      )}
      {pending?.type === "choose-attribute-tokens" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing leftover pips.</WaitingBanner>
      )}

      {pending?.type === "choose-effect-mode" && isPendingChooser && (
        <ChooseEffectModePrompt
          state={state}
          pending={pending}
          onResolve={(modeIndex) => {
            tryDispatch({
              type: "RESOLVE_CHOOSE_EFFECT_MODE",
              playerId: pending.controllerId,
              modeIndex,
            });
          }}
        />
      )}
      {pending?.type === "choose-effect-mode" && !isPendingChooser && (
        <WaitingBanner>
          Opponent is choosing a mode.
        </WaitingBanner>
      )}

      {pending?.type === "convert-symbols" && isPendingChooser && (
        <ConvertSymbolsModal
          state={state}
          amount={pending.amount}
          eligibleSymbolIds={pending.eligibleSymbolIds}
          onConfirm={(replacements) =>
            tryDispatch({
              type: "RESOLVE_CONVERT_SYMBOLS",
              playerId: pending.controllerId,
              replacements,
            })
          }
        />
      )}
      {pending?.type === "convert-symbols" && !isPendingChooser && (
        <WaitingBanner>Opponent is converting symbols.</WaitingBanner>
      )}

      {pending?.type === "copy-pool-symbol" && isPendingChooser && (
        <CopyPoolSymbolModal
          state={state}
          controllerId={pending.controllerId}
          onPick={(symbol) =>
            tryDispatch({
              type: "RESOLVE_COPY_POOL_SYMBOL",
              playerId: pending.controllerId,
              symbol,
            })
          }
        />
      )}
      {pending?.type === "copy-pool-symbol" && !isPendingChooser && (
        <WaitingBanner>Opponent is copying a pool symbol.</WaitingBanner>
      )}

      {pending?.type === "replay-graveyard-tactic" && isPendingChooser && (
        <ReplayGraveyardModal
          state={state}
          controllerId={pending.controllerId}
          onPick={(cardInstanceId) =>
            tryDispatch({
              type: "RESOLVE_REPLAY_GRAVEYARD",
              playerId: pending.controllerId,
              cardInstanceId,
            })
          }
        />
      )}
      {pending?.type === "replay-graveyard-tactic" && !isPendingChooser && (
        <WaitingBanner>Opponent is replaying a graveyard tactic.</WaitingBanner>
      )}

      {pending?.type === "look-top-deck" && isPendingChooser && (
        <LookTopDeckModal
          state={state}
          cardInstanceIds={pending.cardInstanceIds}
          onKeep={(keepId) =>
            tryDispatch({
              type: "RESOLVE_LOOK_TOP_DECK",
              playerId: pending.controllerId,
              keepId,
            })
          }
        />
      )}
      {pending?.type === "look-top-deck" && !isPendingChooser && (
        <WaitingBanner>Opponent is looking at the top of their deck.</WaitingBanner>
      )}

      {pending?.type === "peek-deck" && isPendingChooser && (
        <PeekDeckModal
          state={state}
          cardInstanceId={pending.cardInstanceId}
          onResolve={(putOnBottom) =>
            tryDispatch({
              type: "RESOLVE_PEEK_DECK",
              playerId: pending.controllerId,
              putOnBottom,
            })
          }
        />
      )}
      {pending?.type === "peek-deck" && !isPendingChooser && (
        <WaitingBanner>Opponent is peeking at their deck.</WaitingBanner>
      )}

      {pending?.type === "dark-pact" && isPendingChooser && (
        <DarkPactModal
          state={state}
          controllerId={pending.controllerId}
          onConfirm={(cardInstanceIds) =>
            tryDispatch({
              type: "RESOLVE_DARK_PACT",
              playerId: pending.controllerId,
              cardInstanceIds,
            })
          }
        />
      )}
      {pending?.type === "dark-pact" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing rituals for Dark Pact.</WaitingBanner>
      )}

      {pending?.type === "mind-control" && isPendingChooser && (
        <MindControlModal
          state={state}
          controllerId={pending.controllerId}
          onConfirm={(mode, faceCardIds, overloadInstanceIds) =>
            tryDispatch({
              type: "RESOLVE_MIND_CONTROL",
              playerId: pending.controllerId,
              mode,
              faceCardIds,
              ...(overloadInstanceIds !== undefined ? { overloadInstanceIds } : {}),
            })
          }
        />
      )}
      {pending?.type === "mind-control" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing faces for Mind Control.</WaitingBanner>
      )}

      {pending?.type === "split-damage" && isPendingChooser && (
        <SplitDamageModal
          state={state}
          pending={pending}
          onConfirm={(assignments) =>
            tryDispatch({
              type: "RESOLVE_SPLIT_DAMAGE",
              playerId: pending.controllerId,
              assignments,
            })
          }
        />
      )}
      {pending?.type === "split-damage" && !isPendingChooser && (
        <WaitingBanner>Opponent is assigning split damage.</WaitingBanner>
      )}

      {pending?.type === "choose-silence-host" && isPendingChooser && (
        <ChooseSilenceHostModal
          state={state}
          controllerId={pending.controllerId}
          hosts={pending.hosts}
          onPick={(choice) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_SILENCE_HOST",
              playerId: pending.controllerId,
              choice,
            })
          }
        />
      )}
      {pending?.type === "choose-silence-host" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing a host to Silence.</WaitingBanner>
      )}

      {pending?.type === "choose-bounce-card" && isPendingChooser && (
        <ChooseBounceCardModal
          state={state}
          controllerId={pending.controllerId}
          hosts={pending.hosts}
          onPick={(choice) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_BOUNCE_CARD",
              playerId: pending.controllerId,
              choice,
            })
          }
        />
      )}
      {pending?.type === "choose-bounce-card" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing a card to Bounce.</WaitingBanner>
      )}

      {pending?.type === "choose-pool-symbol" && isPendingChooser && (
        <ChoosePoolSymbolModal
          state={state}
          eligibleSymbolIds={pending.eligibleSymbolIds}
          onPick={(symbolId) =>
            tryDispatch({
              type: "RESOLVE_CHOOSE_POOL_SYMBOL",
              playerId: pending.controllerId,
              symbolId,
            })
          }
        />
      )}
      {pending?.type === "choose-pool-symbol" && !isPendingChooser && (
        <WaitingBanner>Opponent is choosing a pool symbol.</WaitingBanner>
      )}

      {pending?.type === "optional-bonus-attack" && isPendingChooser && (
        <OptionalBonusAttackModal
          state={state}
          creatureId={pending.creatureId}
          onDecline={() =>
            tryDispatch({
              type: "RESOLVE_OPTIONAL_BONUS_ATTACK",
              playerId: pending.controllerId,
              accept: false,
            })
          }
          onAttack={(attackId, targetId) =>
            tryDispatch({
              type: "RESOLVE_OPTIONAL_BONUS_ATTACK",
              playerId: pending.controllerId,
              accept: true,
              attackId,
              targetId,
            })
          }
        />
      )}
      {pending?.type === "optional-bonus-attack" && !isPendingChooser && (
        <WaitingBanner>Opponent may declare a bonus basic attack.</WaitingBanner>
      )}

      {pending?.type === "replace-ko-active" && (
        <ReplaceKoActivePrompt
          state={state}
          pending={pending}
          isChooser={isPendingChooser}
          onPick={(creatureId) =>
            tryDispatch({ type: "RESOLVE_REPLACE_KO_ACTIVE", playerId: pending.controllerId, creatureId })
          }
        />
      )}
      {pending?.type === "tag-out-active" && (
        <TagOutPrompt
          state={state}
          pending={pending}
          isChooser={isPendingChooser}
          onPick={(creatureId) =>
            tryDispatch({ type: "RESOLVE_TAG_OUT", playerId: pending.controllerId, creatureId })
          }
        />
      )}

      {reactionPriorityLive && !isPendingChooser && (
        <WaitingBanner>
          {`${pending.priorityPlayerId} holds reaction priority — they may respond or Pass.`}
        </WaitingBanner>
      )}

      <AttackArrowOverlay pairs={attackArrows} />

      <MatchTable
        tagSkirmish={tagSkirmish}
        state={state}
        intent={intent}
        actingId={actingId}
        canAct={canAct}
        canEndSequence={canEndSequence}
        isOnline={isOnline}
        localPlayerId={localPlayerId}
        onCreatureClick={onCreatureClick}
        onAttackChoose={(attackerId, attackId) =>
          setIntent({ kind: "attack", attackerId, attackId })
        }
        onCancelAttack={clearIntent}
        onRitualActivate={(id) =>
          tryDispatch({ type: "ACTIVATE_RITUAL", playerId: actingId, cardInstanceId: id })
        }
        onTag={onTagReserve}
        onAssist={onAssistReserve}
        onUseCardHit={onUseCardHit}
        onUseTechnique={onUseTechnique}
        onGoToPhase={goToPhase}
        onEndTurn={endTurn}
        onEndSequence={onEndSequence}
      />
      <div className="fixed inset-x-0 bottom-0 z-30 overflow-visible border-t border-stone-800/80 bg-[var(--felt-deep)]/95 shadow-[0_-12px_40px_rgba(0,0,0,0.35)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 overflow-visible px-4 py-2 sm:px-6">
          <button
            type="button"
            className="-mb-1 flex w-full items-center justify-center py-1 text-stone-500 hover:text-[var(--accent)]"
            aria-expanded={!handCollapsed}
            aria-controls="match-hand-dock"
            aria-label={handCollapsed ? "Show hand" : "Hide hand"}
            onClick={() => setHandCollapsed((collapsed) => !collapsed)}
          >
            <svg
              viewBox="0 0 24 24"
              className={
                handCollapsed
                  ? "size-5 rotate-180 transition-transform"
                  : "size-5 transition-transform"
              }
              aria-hidden="true"
            >
              <path
                d="M6 9l6 6 6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          {isSpectator ? (
            <>
              {reactionPriorityLive && (
                <div className="flex flex-wrap items-center gap-3 rounded border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                    Chain ({String(state.chainStack.length)} link
                    {state.chainStack.length === 1 ? "" : "s"}) — priority:{" "}
                    <strong>{pending.priorityPlayerId}</strong>
                    {state.chainStack.length > 0 && (
                      <>
                        {" · "}
                        <ChainLinkHover state={state} link={state.chainStack.at(-1)} />
                      </>
                    )}
                  </span>
                  <span className="text-xs text-amber-200/70">Observing — cannot pass</span>
                </div>
              )}
              <div
                id="match-hand-dock"
                className={handCollapsed ? "hidden" : "flex flex-col gap-3"}
              >
                <SpectatorSeatDock
                  state={state}
                  playerId={MATCH_P2}
                  phase={phase}
                  pendingReaction={reactionPriorityLive}
                />
                <SpectatorSeatDock
                  state={state}
                  playerId={MATCH_P1}
                  phase={phase}
                  pendingReaction={reactionPriorityLive}
                />
              </div>
            </>
          ) : (
            <>
          <SymbolPool
            state={state}
            playerId={dockPlayerId}
            phase={phase}
            selected={intent.kind === "absorb" ? intent.symbolId : null}
            onSelect={(symbolId) => {
              if (!canAct || phase !== "actions") return;
              const pip = state.symbols[symbolId];
              if (pip === undefined) return;
              if (isAttributeSymbol(pip.symbol)) {
                if (!canAbsorbSymbol(state, activeId, symbolId)) return;
                tryDispatch({
                  type: "ABSORB_SYMBOL",
                  playerId: activeId,
                  symbolId,
                });
                return;
              }
              // Shield: arm absorb, then click a living owned creature.
              setIntent({ kind: "absorb", symbolId });
            }}
          />

          {reactionPriorityLive && (
            <div className="flex flex-wrap items-center gap-3 rounded border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">
              <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                Chain ({String(state.chainStack.length)} link
                {state.chainStack.length === 1 ? "" : "s"}) — priority:{" "}
                <strong>{pending.priorityPlayerId}</strong>
                {state.chainStack.length > 0 && (
                  <>
                    {" · "}
                    <ChainLinkHover state={state} link={state.chainStack.at(-1)} />
                  </>
                )}
              </span>
              <button
                type="button"
                className="rounded border border-amber-600 bg-amber-900/50 px-2.5 py-1 text-xs font-medium hover:border-amber-400 disabled:opacity-40"
                disabled={!canAct}
                onClick={passPriority}
              >
                Pass priority
              </button>
            </div>
          )}

          {reactionPriorityLive && (
            <ClashOfferBar
              state={state}
              playerId={pending.priorityPlayerId}
              canAct={canAct}
              onCommit={(cardInstanceId) =>
                tryDispatch(clashCommitAction(pending.priorityPlayerId, cardInstanceId))
              }
              onComplete={(techniqueId, secondaryCardInstanceId) =>
                tryDispatch(
                  clashCompleteTechniqueAction(
                    pending.priorityPlayerId,
                    techniqueId,
                    secondaryCardInstanceId,
                  ),
                )
              }
            />
          )}

          {modifyDef?.modifySubject !== undefined && modifyChoices.length > 0 && (
            <ModifyPlayPrompt
              key={intent.kind === "play" ? intent.cardInstanceId : "modify"}
              state={state}
              cardName={modifyDef.name}
              choices={modifyChoices}
              onChoose={(choice) => {
                if (intent.kind !== "play") return;
                tryDispatch(playActionFromModifyChoice(actingId, intent.cardInstanceId, choice));
              }}
              onCancel={clearIntent}
            />
          )}

          <div
            id="match-hand-dock"
            className={handCollapsed ? "hidden" : "flex items-end gap-3"}
          >
            <div className="min-w-0 flex-1 overflow-hidden">
              <HandStrip
                state={state}
                playerId={dockPlayerId}
                phase={phase}
                canAct={canAct}
                reactionWindow={reactionPriorityLive}
                selected={selectedHandCardId(intent)}
                onPlay={beginPlay}
                onCancel={clearIntent}
              />
            </div>
            <ZoneDocks state={state} playerId={dockPlayerId} />
          </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
