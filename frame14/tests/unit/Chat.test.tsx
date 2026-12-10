// The Chat page's parts (0.183.0): the composer — Enter sends, Shift+Enter
// is a new line, Send waits for the reply and Stop stops it — and a message
// as it is drawn: a question, a reply waiting, failed or stopped, and the
// line above a question whose reply began a new conversation.
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChatComposer } from "../../src/components/ChatComposer";
import { ChatEmptyState } from "../../src/components/ChatEmptyState";
import { ChatMessage } from "../../src/components/ChatMessage";
import { renderWithProviders } from "./helpers/render";

describe("ChatComposer", () => {
  it("sends on Enter and empties the field; Shift+Enter is a new line", () => {
    const onSend = vi.fn();
    renderWithProviders(<ChatComposer busy={false} disabled={false} onSend={onSend} onStop={vi.fn()} />);
    const field = screen.getByRole("textbox", { name: "Message" });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    fireEvent.change(field, { target: { value: "Hello" } });
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Hello");
    expect(field).toHaveValue("");
  });

  it("sends with the button, and not a field of spaces", () => {
    const onSend = vi.fn();
    renderWithProviders(<ChatComposer busy={false} disabled={false} onSend={onSend} onStop={vi.fn()} />);
    const field = screen.getByRole("textbox", { name: "Message" });
    fireEvent.change(field, { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "Is the porch light on?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSend).toHaveBeenCalledWith("Is the porch light on?");
  });

  it("is Stop while a reply comes, and keeps the next question until it is done", () => {
    const onSend = vi.fn();
    const onStop = vi.fn();
    renderWithProviders(<ChatComposer busy disabled={false} onSend={onSend} onStop={onStop} />);
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(onStop).toHaveBeenCalledOnce();

    const field = screen.getByRole("textbox", { name: "Message" });
    expect(field).toBeEnabled();
    fireEvent.change(field, { target: { value: "Next" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    expect(field).toHaveValue("Next");
  });

  it("asks for a question by the assistant's name, the house without one", () => {
    const { rerender } = renderWithProviders(
      <ChatComposer busy={false} disabled={false} onSend={vi.fn()} onStop={vi.fn()} assistant="Jetson" />,
    );
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute("placeholder", "Ask Jetson…");
    rerender(<ChatComposer busy={false} disabled={false} onSend={vi.fn()} onStop={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Message" })).toHaveAttribute("placeholder", "Ask the house…");
  });

  it("takes nothing when there is nobody to ask, and its type is a whole rem", () => {
    renderWithProviders(<ChatComposer busy={false} disabled onSend={vi.fn()} onStop={vi.fn()} />);
    const field = screen.getByRole("textbox", { name: "Message" });
    expect(field).toBeDisabled();
    expect(field).toHaveAttribute("placeholder", "Nobody to ask right now");
    expect(field).toHaveAttribute("enterkeyhint", "send");
  });
});

describe("ChatMessage", () => {
  it("draws a question, with the new conversation's line above it when its reply began one", () => {
    const { rerender, container } = renderWithProviders(
      <ChatMessage message={{ id: "1", role: "user", text: "Hi\nthere", at: 0 }} />,
    );
    expect(container.querySelector('[data-chat-message="user"]')).toHaveTextContent("Hi there");
    expect(container.querySelector("[data-chat-started-over]")).toBeNull();

    rerender(<ChatMessage message={{ id: "1", role: "user", text: "Hi", at: 0, startedOver: true }} />);
    expect(container.querySelector("[data-chat-started-over]")).toHaveTextContent(
      "New conversation — the assistant has forgotten the messages above",
    );
  });

  it("draws a reply waiting with its dots and the slow hint, then its words", () => {
    const { rerender, container } = renderWithProviders(
      <ChatMessage message={{ id: "2", role: "assistant", text: "", at: 0, status: "waiting" }} slowHint="waking-model" />,
    );
    expect(screen.getByRole("status", { name: "The assistant is writing" })).toBeInTheDocument();
    expect(screen.getByText(/The model is waking up/)).toBeInTheDocument();
    expect(container.querySelector("[data-chat-message]")).toHaveAttribute("aria-busy", "true");

    rerender(<ChatMessage message={{ id: "2", role: "assistant", text: "It's 72°.", at: 0, status: "done" }} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("[data-chat-message]")).toHaveAttribute("data-chat-status", "done");
    expect(container.querySelector("[data-chat-message]")).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText("It's 72°.")).toBeInTheDocument();
  });

  it("offers Try again on a failed or stopped reply it is given it for", () => {
    const onRetry = vi.fn();
    const { rerender } = renderWithProviders(
      <ChatMessage
        message={{ id: "3", role: "assistant", text: "The assistant took too long to answer.", at: 0, status: "failed" }}
        onRetry={onRetry}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(<ChatMessage message={{ id: "3", role: "assistant", text: "Once", at: 0, status: "stopped" }} onRetry={onRetry} />);
    expect(screen.getByText("Stopped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();

    // Not on an earlier one, nor on one that's done.
    rerender(<ChatMessage message={{ id: "3", role: "assistant", text: "Once", at: 0, status: "stopped" }} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    rerender(<ChatMessage message={{ id: "3", role: "assistant", text: "Hi", at: 0, status: "done" }} onRetry={onRetry} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("ChatEmptyState", () => {
  it("names the assistant by its pipeline (Home Assistant's Assistant), its agent without one, or says why there is none", () => {
    const { rerender, container } = renderWithProviders(
      <ChatEmptyState config={{ enabled: true, name: "Jetson", agentName: "Unsloth Qwen3.5 4b Gguf:q4 K M" }} />,
    );
    // "Talk to Jetson" (0.183.2), over what it is.
    expect(container).toHaveTextContent("Talk to JetsonThe assistant the mic uses.");
    // Less a note in brackets (0.183.1): "Just talk to Orin not (llama.cpp)".
    rerender(<ChatEmptyState config={{ enabled: true, name: "Jetson (llama.cpp)", agentName: "Unsloth Qwen3.5 4b Gguf:q4 K M" }} />);
    expect(container).toHaveTextContent("Talk to JetsonThe assistant the mic uses.");
    rerender(<ChatEmptyState config={{ enabled: true, name: "Home (main) assistant", agentName: null }} />);
    expect(container).toHaveTextContent("Talk to Home (main) assistant");
    rerender(<ChatEmptyState config={{ enabled: true, name: "", agentName: "Local Model" }} />);
    expect(container).toHaveTextContent("Talk to Local Model");
    rerender(<ChatEmptyState config={undefined} />);
    expect(container).toHaveTextContent("Ask the houseTalk to the assistant the mic uses.");
    rerender(<ChatEmptyState config={{ enabled: false, error: "unknown_pipeline" }} />);
    expect(container).toHaveTextContent("The voice pipeline is missing");
    rerender(<ChatEmptyState config={{ enabled: false, error: "ha_unreachable" }} />);
    expect(container).toHaveTextContent("Home Assistant isn't reachable");
  });
});
