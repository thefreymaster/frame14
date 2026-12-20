import { Text } from "@chakra-ui/react";
import { IoConstructOutline } from "react-icons/io5";
import { setAdvanced, useAdvanced } from "../lib/deviceMode";
import { Board } from "./Board";
import { SectionTitle } from "./SectionTitle/SectionTitle";
import { Switch } from "./ui/switch";

/**
 * Settings' Advanced switch (0.189.0, lib/deviceMode), a card of its own at
 * the foot of the Device tab (0.189.1, the user: "Move the advanced switch to
 * its own card and have it be the last card"; it was first in the page's
 * header). The card is the switch: its header holds it where another card's
 * chevron is, and what it brings is said under it. Nothing to fold away, so
 * it doesn't fold, as the Views card doesn't.
 */
export function AdvancedBoard() {
  const advanced = useAdvanced();
  return (
    <Board
      title={<SectionTitle icon={<IoConstructOutline />}>Advanced</SectionTitle>}
      action={
        <Switch
          checked={advanced}
          onCheckedChange={(e) => setAdvanced(e.checked)}
          inputProps={{ "aria-label": "Advanced" }}
          data-advanced-switch=""
        />
      }
    >
      <Text textStyle="sm" color="fg.muted">
        Frame mode, the frames&apos; views and display, voice, and every
        setting.
      </Text>
    </Board>
  );
}
