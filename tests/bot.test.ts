import { expect, it } from 'vitest';
import { answer } from '../server/worker';

const post = (body: unknown, path = '/telegram') => answer(new Request(`https://lochinair.com${path}`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));

it('greets a player with a button that opens the game', async () => {
  const r = await post({ update_id: 1, message: { message_id: 1, chat: { id: 77, type: 'private' }, text: '/start' } }), d = await r.json();
  expect(r.headers.get('content-type')).toContain('application/json');
  expect(d).toMatchObject({ method: 'sendMessage', chat_id: 77, reply_markup: { inline_keyboard: [[{ web_app: { url: 'https://lochinair.com/' } }]] } });
});
it('stays silent, but content, for everything else', async () => {
  for (const u of ['no json', {}, { message: { chat: { id: 5, type: 'group' }, text: '/start' } }, { message: { chat: { id: 5, type: 'private' } } }]) {
    const r = await post(u); expect(r.status).toBe(200); expect(await r.text()).toBe('');
  }
});
it('has nothing at other addresses', async () => {
  expect((await post({}, '/x')).status).toBe(404);
  expect((await answer(new Request('https://lochinair.com/telegram'))).status).toBe(405);
});
