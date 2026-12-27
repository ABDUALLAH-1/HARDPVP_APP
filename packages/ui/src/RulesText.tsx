/** The Fight Rules as owners write them: `# ` starts a heading, `- ` a point, anything else is a paragraph. */
export function RulesText({ text, dir }: { text: string; dir?: 'ltr' | 'rtl' }) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return (
    <div className="rules-text" dir={dir}>
      {lines.map((line, i) =>
        line.startsWith('# ') ? (
          <h2 key={i}>{line.slice(2)}</h2>
        ) : line.startsWith('- ') ? (
          <p className="point" key={i}>
            {line.slice(2)}
          </p>
        ) : (
          <p key={i}>{line}</p>
        ),
      )}
    </div>
  );
}
