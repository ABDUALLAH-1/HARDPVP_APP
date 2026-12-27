import type { MatchDetail } from '@hardpvp/shared';
import { Dialog, Quiet, t, useLoad } from '@hardpvp/ui';
import { Copy, Download, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../net/api.ts';
import { platform } from '../platform.ts';
import { attempt, notify, useApp } from '../state.ts';
import { drawCard } from './card.ts';

/** Makes a picture of a Match, to copy or to save. */
export function ShareMatch({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Quiet onClick={() => setOpen(true)}>
        <Share2 size="1.1rem" /> {t('Share')}
      </Quiet>
      {open && <Card id={id} onClose={() => setOpen(false)} />}
    </>
  );
}

function Card({ id, onClose }: { id: string; onClose: () => void }) {
  const myId = useApp((s) => s.me?.id ?? null);
  const { data, error, reload } = useLoad(id, async () => {
    const { match } = await api.get<{ match: MatchDetail }>(`/v1/matches/${id}`);
    return { match, png: await drawCard(match, myId) };
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) return;
    const next = URL.createObjectURL(data.png);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);
  const save = async (match: MatchDetail, png: Blob) => {
    const path = await platform.savePicture(`HARDPVP ${new Date(match.endedAt).toISOString().slice(0, 10)} ${match.id.slice(0, 8)}.png`, png);
    notify({ tone: 'good', title: t('Picture saved'), body: path });
  };
  return (
    <Dialog title={t('Share this match')} onClose={onClose}>
      <div className="stack">
        {url ? <img className="share-card" src={url} alt="" /> : <p className="soft">{error ?? t('Drawing the picture')}</p>}
        <div className="row">
          {data && (
            <>
              <Quiet onClick={() => void attempt(navigator.clipboard.write([new ClipboardItem({ 'image/png': data.png })]), t('Picture copied. Paste it in Discord.'))}>
                <Copy size="1.1rem" /> {t('Copy picture')}
              </Quiet>
              <Quiet onClick={() => void attempt(save(data.match, data.png))}>
                <Download size="1.1rem" /> {t('Save picture')}
              </Quiet>
            </>
          )}
          {!data && error && <Quiet onClick={reload}>{t('Try again')}</Quiet>}
        </div>
      </div>
    </Dialog>
  );
}
