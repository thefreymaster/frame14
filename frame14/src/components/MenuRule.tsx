import { Box } from "@chakra-ui/react";
import { skin } from "../lib/skins";
import { onGlass } from "../lib/themePalettes";

// Drawn only where the cards are glass (Apple Home).
const SHOWN = onGlass({ display: "block" });

/**
 * The line between a menu's sections, as the Home app's menus have them
 * (0.189.2, from the user's screenshot of its own: "Only in the Apple home
 * theme") — the title from the facts, the facts from an action, the pages
 * from Settings: a line of `menu.rule`, 0.625rem of room above and below
 * (the Home app's 10pt). Its inset is the menu's to give (its `css`, by
 * `data-menu-rule`): a little short of where the rows' words begin, as
 * there. Nothing in any other palette, whose menus are as they were.
 */
export function MenuRule() {
  return (
    <Box
      role="separator"
      aria-orientation="horizontal"
      data-menu-rule=""
      display="none"
      flexShrink={0}
      h="1px"
      my="0.625rem"
      bg="menu.rule"
      css={[SHOWN, skin("menuRule")]}
    />
  );
}
