"use client";

interface SpeechBubbleProps {
  text: string;
  agentName: string;
  onClose: () => void;
}

export function SpeechBubble({ text, agentName, onClose }: SpeechBubbleProps) {
  return (
    <div className="speech-bubble" onClick={(e) => e.stopPropagation()}>
      <div className="speech-bubble__header">
        <span className="speech-bubble__agent">{agentName}</span>
        <button
          className="speech-bubble__close"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          title="Close"
        >
          ✕
        </button>
      </div>
      <div className="speech-bubble__body">
        <p className="speech-bubble__text">{text}</p>
      </div>
      <div className="speech-bubble__tail" />
    </div>
  );
}
