import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  formatEffectRegion,
  formatTypeLine,
  canAffordPlay,
  canResolvePlayEffects,
  getCard,
  handOf,
  hasPlayableEffect,
  isEnabledHandReaction,
  isLegalExPlay,
  legalModifyPlays,
  type CardInstance,
  type CardInstanceId,
  type GameState,
  type PlayerId,
} from "@server";
import { CardNameRow } from "@client/ui/cards/CardNameRow";
import { KeywordRemindersTooltip, KeywordRichText } from "@client/ui/keywords/KeywordReminders";
import { tacticPrintText } from "@client/ui/keywords/reminders";
import {
  formatCostDetail,
  formatPlayCostHover,
} from "../intents/format";
import { formatHandCombatLine } from "../intents/handCombatLine";
import { CARD_DRAG_MIME } from "../intents/stagedCombat";
import {
  btnClass,
  btnHand,
  btnHandPrimary,
  btnPrimary,
} from "../styles";
import {
  fixedTooltipPairStyle,
  INSPECT_TOOLTIP_GAP_PX,
  INSPECT_TOOLTIP_WIDTH_PX,
  placeTooltipPair,
  type AnchoredTooltipPairPos,
} from "../tooltips/anchoredTooltip";

export function HandStrip({
  state,
  playerId,
  phase,
  canAct,
  reactionWindow,
  selected,
  onPlay,
  onCancel,
  idleLabel,
}: {
  state: GameState;
  playerId: PlayerId;
  phase: GameState["phase"];
  canAct: boolean;
  reactionWindow: boolean;
  selected: CardInstanceId | null;
  onPlay: (card: CardInstance) => void;
  onCancel: () => void;
  idleLabel?: string;
}) {
  const hand = handOf(state, playerId);
  const actionsPhase = phase === "actions";
  const actionsLive = actionsPhase && canAct && !reactionWindow;
  const reactionsLive = reactionWindow && canAct;
  const canStageHit = canAct && actionsPhase && !reactionWindow;
  const [hoveredId, setHoveredId] = useState<CardInstanceId | null>(null);
  const [pairPos, setPairPos] = useState<AnchoredTooltipPairPos | null>(null);
  const cardRefs = useRef<Map<CardInstanceId, HTMLDivElement>>(new Map());
  const scrollerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const placePair = () => {
      if (hoveredId === null) {
        setPairPos(null);
        return;
      }
      const node = cardRefs.current.get(hoveredId);
      if (node === undefined) {
        setPairPos(null);
        return;
      }
      const rect = node.getBoundingClientRect();
      const scroller = scrollerRef.current;
      if (scroller !== null) {
        const box = scroller.getBoundingClientRect();
        if (rect.bottom < box.top || rect.top > box.bottom) {
          setPairPos(null);
          return;
        }
      }
      setPairPos(placeTooltipPair(rect, INSPECT_TOOLTIP_WIDTH_PX, INSPECT_TOOLTIP_GAP_PX, "above"));
    };

    placePair();
    const scroller = scrollerRef.current;
    if (scroller === null) return;
    scroller.addEventListener("scroll", placePair, { passive: true });
    return () => scroller.removeEventListener("scroll", placePair);
  }, [hoveredId, hand.length]);

  useEffect(() => {
    const node = scrollerRef.current;
    if (node === null) return;
    const onWheel = (event: WheelEvent) => {
      if (node.scrollHeight <= node.clientHeight + 1) return;
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      event.preventDefault();
      event.stopPropagation();
      const step = node.clientHeight + 12;
      const dir = event.deltaY > 0 ? 1 : -1;
      node.scrollTo({
        top: Math.max(0, Math.round(node.scrollTop / step) * step + dir * step),
      });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [hand.length]);

  const hoveredCard = hoveredId !== null ? hand.find((card) => card.id === hoveredId) : undefined;
  const hoveredDef =
    hoveredCard !== undefined ? getCard(hoveredCard.cardId) : undefined;

  const statusHint = !canAct
    ? ` · ${idleLabel ?? "opponent's turn"}`
    : reactionWindow
      ? " · respond or pass"
      : !actionsPhase
        ? " · wait for actions"
        : " · play";

  return (
    <section className="rounded-lg border border-stone-800/80 bg-black/30 p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-200/70">
          Hand ({hand.length}) · {playerId}
          {statusHint}
        </h2>
        {selected !== null && (
          <button type="button" className={btnClass} onClick={onCancel}>
            Cancel selection
          </button>
        )}
      </div>
      <div
        ref={scrollerRef}
        className="flex max-h-[10.75rem] flex-wrap gap-3 overflow-x-hidden overflow-y-auto overscroll-y-contain snap-y snap-mandatory"
      >
        {hand.map((card) => {
          const def = getCard(card.cardId);
          if (def === undefined) return null;
          const isSelected = selected === card.id;
          const modifyOffers =
            def.modifySubject !== undefined ? legalModifyPlays(state, playerId, def) : [];
          const canEx = reactionsLive && isLegalExPlay(state, playerId, def);
          const canPlay =
            canEx ||
            (hasPlayableEffect(def) &&
              canAffordPlay(state, playerId, def) &&
              (def.modifySubject !== undefined
                ? modifyOffers.length > 0
                : actionsLive && canResolvePlayEffects(state, playerId, def)));
          const canRespond = reactionsLive && isEnabledHandReaction(state, playerId, def);
          const combatLine = formatHandCombatLine(state, card.id);

          return (
            <div
              key={card.id}
              ref={(node) => {
                if (node === null) cardRefs.current.delete(card.id);
                else cardRefs.current.set(card.id, node);
              }}
              draggable={canStageHit}
              onDragStart={(event) => {
                if (!canStageHit) {
                  event.preventDefault();
                  return;
                }
                event.dataTransfer.setData(CARD_DRAG_MIME, card.id);
                event.dataTransfer.setData("text/plain", card.id);
                event.dataTransfer.effectAllowed = "move";
              }}
              className={
                isSelected
                  ? "min-h-[10.75rem] w-60 shrink-0 snap-start snap-always rounded border border-[var(--accent)] bg-stone-900 p-3"
                  : "min-h-[10.75rem] w-60 shrink-0 snap-start snap-always rounded border border-stone-700 bg-stone-950 p-3"
              }
              onMouseEnter={() => setHoveredId(card.id)}
              onMouseLeave={() => setHoveredId((current) => (current === card.id ? null : current))}
            >
              <CardNameRow
                name={def.name}
                {...(def.combatRole !== undefined ? { combatRole: def.combatRole } : {})}
                nameClassName="text-sm font-medium text-stone-100"
              />
              {combatLine !== null ? (
                <p
                  className="mt-1 whitespace-normal break-words text-[0.65rem] leading-snug text-amber-100/80"
                  data-hand-combat-line
                >
                  {combatLine}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-stone-500">
                {formatCostDetail(def, def.subtypes.join("/"))}
              </p>
              <div className="mt-3 flex flex-nowrap gap-1.5">
                {(actionsLive || modifyOffers.length > 0 || canEx) && (
                  <>
                    <button
                      type="button"
                      className={canPlay ? btnHandPrimary : `${btnHand} opacity-40`}
                      disabled={!canPlay}
                      onClick={() => onPlay(card)}
                    >
                      Play
                    </button>
                  </>
                )}
                {reactionsLive && (
                  <button
                    type="button"
                    className={canRespond ? btnPrimary : `${btnClass} opacity-40`}
                    disabled={!canRespond}
                    onClick={() => onPlay(card)}
                  >
                    Respond
                  </button>
                )}
                {!actionsLive && !reactionsLive && (
                  <p className="text-[0.65rem] text-stone-600">
                    {!canAct ? "Waiting" : "Not this phase"}
                  </p>
                )}
              </div>
            </div>
          );
        })}
        {hand.length === 0 && <p className="text-sm text-stone-600">Empty hand</p>}
      </div>

      {hoveredDef !== undefined &&
        pairPos !== null &&
        createPortal(
          <>
            <div
              className="pointer-events-none fixed z-[70] w-64 overflow-y-auto rounded border border-stone-600 bg-stone-950 p-3 text-left shadow-xl"
              style={fixedTooltipPairStyle(pairPos, "primary")}
              role="tooltip"
            >
              <CardNameRow
                name={hoveredDef.name}
                {...(hoveredDef.combatRole !== undefined ? { combatRole: hoveredDef.combatRole } : {})}
                nameClassName="text-sm font-medium text-stone-100"
              />
              {hoveredCard !== undefined && formatHandCombatLine(state, hoveredCard.id) !== null ? (
                <p className="mt-1 whitespace-normal break-words text-xs text-amber-100/80">
                  {formatHandCombatLine(state, hoveredCard.id)}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-stone-400">
                {formatPlayCostHover(hoveredDef)}
              </p>
              <div className="mt-2 font-[family-name:var(--font-card)] text-[0.7rem] leading-relaxed text-stone-300">
                <p>
                  <KeywordRichText text={formatTypeLine(hoveredDef)} />
                </p>
                <div
                  className="my-2 -mx-3 h-px bg-gradient-to-r from-transparent via-[#b4a79c]/70 to-transparent"
                  role="separator"
                  aria-hidden
                />
                {formatEffectRegion(hoveredDef).map((line) => (
                  <p key={line}>
                    <KeywordRichText text={line} />
                  </p>
                ))}
              </div>
            </div>
            <div
              className="pointer-events-none fixed z-[70] w-64 overflow-y-auto rounded border border-amber-700/50 bg-stone-950 p-3 text-left shadow-xl"
              style={fixedTooltipPairStyle(pairPos, "secondary")}
              role="tooltip"
            >
              <KeywordRemindersTooltip print={tacticPrintText(hoveredDef)} />
            </div>
          </>,
          document.body,
        )}
    </section>
  );
}
