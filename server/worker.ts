/**
 * The bot's answer: a greeting and a button that opens the game. Cloudflare runs this only for /telegram;
 * the game itself is plain files that never pass through here.
 * Telegram takes one call inside the answer to its own request (core.telegram.org/bots/api#making-requests-when-getting-updates),
 * so the bot's token is not needed here and is kept nowhere.
 */
const GAME = 'https://lochinair.com/';
interface Update { message?: { chat?: { id?: number; type?: string }; text?: string } }

const TEXT = `Welcome to Lochin Air, pilot.
Take off, land and fly your missions right here in Telegram.

[Lochin Air'ga xush kelibsiz, uchuvchi.
Shu yerda, Telegram ichida uchib ko'ring, qo'ning va missiyalarni bajaring.]`;

export async function answer(request: Request): Promise<Response> {
  if (new URL(request.url).pathname !== '/telegram') return new Response('Not found', { status: 404 });
  if (request.method !== 'POST') return new Response('Not allowed', { status: 405, headers: { allow: 'POST' } });
  const update = (await request.json().catch(() => null)) as Update | null, m = update?.message;
  // Always 200: Telegram sends a refused update again and again.
  if (m?.chat?.type !== 'private' || typeof m.chat.id !== 'number' || typeof m.text !== 'string') return new Response();
  return Response.json({
    method: 'sendMessage', chat_id: m.chat.id, text: TEXT,
    reply_markup: { inline_keyboard: [[{ text: "Play [O'ynash]", web_app: { url: GAME } }]] },
  });
}
export default { fetch: answer };
