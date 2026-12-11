// A small confirmation toast, bottom-centre. The parent shows it after a
// successful add / edit / delete and clears it after a few seconds.
export default function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
