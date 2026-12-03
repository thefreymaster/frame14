import { Field } from "@chakra-ui/react";
import { roomGroups, type VacuumRoom } from "../lib/vacuum";
import { NativeSelectField, NativeSelectRoot } from "./ui/native-select";

/** The select's value for a clean of everywhere the vacuum is. */
export const ALL_ROOMS = "";

/**
 * Where the vacuum's Clean goes (0.182.0): everywhere, or one of its rooms —
 * the Home Assistant areas its entity settings match to its segments — listed
 * under the map ("floor") each is on. A room on a map the vacuum isn't on is
 * there but can't be picked: Roborock cleans only the map it is on. A native
 * select: the phone's and the wall tablet's own picker.
 */
export function VacuumRoomSelect({
  rooms,
  currentMap,
  value,
  onChange,
  disabled,
}: {
  rooms: VacuumRoom[];
  currentMap: string | null;
  value: string;
  onChange: (room: string) => void;
  disabled: boolean;
}) {
  const groups = roomGroups(rooms, currentMap);
  const mapped = groups.some((g) => g.map != null);

  return (
    <Field.Root disabled={disabled}>
      <Field.Label>Room</Field.Label>
      <NativeSelectRoot disabled={disabled}>
        <NativeSelectField
          data-vacuum-rooms
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value={ALL_ROOMS}>
            {currentMap ? `All of ${currentMap}` : "All rooms"}
          </option>
          {groups.map((group) => {
            const options = group.rooms.map((room) => (
              <option key={room.id} value={room.id} disabled={!group.reachable}>
                {room.name}
              </option>
            ));
            if (!mapped) return options;
            const label = group.map ?? "Other rooms";
            return (
              <optgroup
                key={label}
                label={group.reachable ? label : `${label} (not the current map)`}
                disabled={!group.reachable}
              >
                {options}
              </optgroup>
            );
          })}
        </NativeSelectField>
      </NativeSelectRoot>
    </Field.Root>
  );
}
