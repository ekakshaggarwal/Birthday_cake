export default function WishMessageOverlay({ visible, content, onContinue }) {
  if (!visible) return null;

  const paragraphs = [content.messageParagraph1, content.messageParagraph2].filter(Boolean);

  return (
    <div className="message-overlay" role="dialog" aria-label="Birthday letter for Mahima">
      <div className="message-letter">
        <div className="message-letter__inner">
          <p className="message-letter__eyebrow">{content.messageEyebrow}</p>
          <div className="message-letter__rule" aria-hidden="true" />

          {paragraphs.map((text, idx) => (
            <p
              key={idx}
              className="message-letter__paragraph"
              style={{ animationDelay: `${0.35 + idx * 0.65}s` }}
            >
              {text}
            </p>
          ))}

          <p
            className="message-letter__signature"
            style={{ animationDelay: `${0.4 + paragraphs.length * 0.65}s` }}
          >
            {content.messageSignature}
          </p>

          <div
            style={{
              opacity: 0,
              animation: 'fadeSlideUp 0.9s ease forwards',
              animationDelay: `${0.85 + paragraphs.length * 0.65}s`,
            }}
          >
            <button type="button" className="luxury-btn" onClick={onContinue}>
              {content.messageButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
