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
            kind: "VOICE",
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

  it("renders image attachments with a thumbnail and caption", () => {
    render(
      <MessageBubble
        message={message({
          type: "IMAGE",
          text: "Holiday photo",
          attachments: [
            {
              id: "image-1",
              url: "/api/media/image-1",
              kind: "IMAGE",
              duration: 0,
              mimeType: "image/jpeg",
              size: 2048,
              waveform: null,
              originalFilename: "beach.jpg",
              width: 800,
              height: 600,
              thumbnailUrl: "/api/media/image-1/thumbnail"
            }
          ]
        })}
        own={false}
      />
    );
    expect(screen.getByRole("button", { name: "Open beach.jpg" })).toBeTruthy();
    expect(screen.getByAltText("beach.jpg")).toBeTruthy();
    expect(screen.getByText("Holiday photo")).toBeTruthy();
  });

  it("renders generic file attachments as download links", () => {
    render(
      <MessageBubble
        message={message({
          type: "FILE",
          text: undefined,
          attachments: [
            {
              id: "file-1",
              url: "/api/media/file-1",
              kind: "FILE",
              duration: 0,
              mimeType: "application/pdf",
              size: 4096,
              waveform: null,
              originalFilename: "contract.pdf"
            }
          ]
        })}
        own
      />
    );
    const link = screen.getByRole("link", { name: /contract.pdf/ });
    expect(link.getAttribute("href")).toContain("/api/media/file-1");
    expect(screen.getByText("4 KB")).toBeTruthy();
  });
});
