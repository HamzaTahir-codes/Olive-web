'use client';

/** Last-resort boundary (root layout failed): no providers/fonts available here. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', background: '#fbf8f1', color: '#1c1917', display: 'grid', placeItems: 'center', minHeight: '100vh', margin: 0 }}>
        <div style={{ textAlign: 'center', padding: 24 }}>
          <h1 style={{ fontSize: 24 }}>We&apos;re pressing a fresh batch.</h1>
          <p>Olivia Market will be back shortly.</p>
          <button type="button" onClick={reset} style={{ marginTop: 16, height: 44, padding: '0 16px', borderRadius: 8, border: 0, background: '#4b582a', color: '#fff' }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
