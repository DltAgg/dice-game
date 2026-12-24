import type { GameState, ModifyPlayChoice } from "@server";
import { ModifyPlayBar } from "./ModifyPlayBar";

/** Inline choices for a Modify. Face rewrites choose a hand card, not a die. */
export function ModifyPlayPrompt({
  state: _state,
  cardName,
  choices,
  onChoose,
  onCancel,
}: {
  state: GameState;
  cardName: string;
  choices: readonly ModifyPlayChoice[];
  onChoose: (choice: ModifyPlayChoice) => void;
  onCancel: () => void;
}) {
  return (
    <ModifyPlayBar cardName={cardName} choices={choices} onChoose={onChoose} onCancel={onCancel} />
  );
}
