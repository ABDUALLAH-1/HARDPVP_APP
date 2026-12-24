import { useApp } from '../state.ts';

export function Notices() {
  const notices = useApp((s) => s.notices);
  return (
    <div className="notices" role="status">
      {notices.map((n) => (
        <div className={`notice ${n.tone}`} key={n.id}>
          <strong>{n.title}</strong>
          {n.body && <p className="soft">{n.body}</p>}
        </div>
      ))}
    </div>
  );
}
