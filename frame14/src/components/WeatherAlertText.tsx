import { Text } from "@chakra-ui/react";
import { alertParagraphs } from "../lib/weatherAlerts";

/** NWS's text as its paragraphs. Text only: nothing in it is a link or markup. */
export function WeatherAlertText({ text }: { text: string }) {
  return alertParagraphs(text).map((p, i) => (
    <Text key={i} textStyle="sm" whiteSpace="pre-line">
      {p.label && (
        // A line of its own: run on, it read "What West winds 30 to 40 mph".
        <Text as="span" display="block" fontWeight="semibold">
          {p.label}
        </Text>
      )}
      {p.text}
    </Text>
  ));
}
