import {
  useEffect,
  useState,
} from "react";
import {
  getCard,
  graveyardOf,
  type GameState,
  type PlayerId,
} from "@server";
import {
  BoardModal,
  TacticChoiceContent,
} from "../modals/BoardModal";
import {
  btnClass,
} from "../styles";

export function DockPeekButton({
  label,
  count,
  open,
  ariaLabel,
  onOpen,
}: {
  label: string;
  count: number;
  open: boolean;
  ariaLabel: string;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={`${btnClass} w-full`}
      aria-label={ariaLabel}
      aria-expanded={open}
      onClick={onOpen}
    >
      {label} {count}
    </button>
  );
}

export function ZoneDocks({
  state,
  playerId,
}: {
  state: GameState;
  playerId: PlayerId;
}) {
  const [open, setOpen] = useState<"graveyard" | null>(null);
  const gy = graveyardOf(state, playerId);

  useEffect(() => {
    setOpen(null);
  }, [playerId]);

  return (
    <>
      <div className="flex w-[4.5rem] shrink-0 flex-col gap-2 self-stretch">
        <DockPeekButton
          label="GY"
          count={gy.length}
          open={open === "graveyard"}
          ariaLabel={`View graveyard (${String(gy.length)})`}
          onOpen={() => setOpen("graveyard")}
        />
      </div>
      {open === "graveyard" && (
        <BoardModal
          title="Graveyard"
          subtitle={`${String(gy.length)} card${gy.length === 1 ? "" : "s"} in your graveyard.`}
          onDismiss={() => setOpen(null)}
        >
          <ul className="mt-4 space-y-2">
            {gy.map((card) => (
              <li
                key={card.id}
                className="rounded border border-stone-700 bg-stone-900 px-3 py-2"
              >
                <TacticChoiceContent def={getCard(card.cardId)} fallbackId={card.cardId} />
              </li>
            ))}
            {gy.length === 0 && (
              <li className="text-sm text-stone-500">Empty graveyard</li>
            )}
          </ul>
          <button type="button" className={`${btnClass} mt-4`} onClick={() => setOpen(null)}>
            Close
          </button>
        </BoardModal>
      )}
    </>
  );
}
