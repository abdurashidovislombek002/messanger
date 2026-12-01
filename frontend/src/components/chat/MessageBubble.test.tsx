import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { MessageDto } from "../../types/api";
import { MessageBubble } from "./MessageBubble";

function message(overrides: Partial<MessageDto> = {}): MessageDto {
  return {
    id: "m1",
    conversationId: "c1",
    senderId: "u1",
    type: "TEXT",
    text: "hello world",
    status: "SENT",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

describe("MessageBubble", () => {
  it("renders a text message and its read receipt", () => {
    render(<MessageBubble message={message({ status: "READ" })} own />);
    expect(screen.getByText("hello world")).toBeTruthy();
    expect(screen.getByLabelText("Read")).toBeTruthy();
  });

  it("renders a call entry", () => {
    render(
      <MessageBubble
        message={message({ type: "CALL", text: "Missed video call", status: "SENT" })}
        own={false}
      />
    );
    expect(screen.getByText("Missed video call")).toBeTruthy();
  });

  it("renders a voice message player", () => {
    render(
      <MessageBubble
        message={message({
          type: "VOICE",
          text: undefined,
          media: {
            id: "media-1",
            url: "/api/media/media-1",
            duration: 4,
            mimeType: "audio/webm",
            size: 1024,
            waveform: [0.2, 0.5, 0.8]
          }
        })}
        own
      />
    );
    expect(screen.getByRole("button", { name: "Play voice message" })).toBeTruthy();
  });
});
