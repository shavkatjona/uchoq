/** The Uzbek of an English text, in square brackets: under it, or after it on the same line */
export function uz(text: string, after = false) {
  const e = document.createElement('span');
  e.className = after ? 'tr on' : 'tr'; e.lang = 'uz'; e.textContent = `[${text}]`;
  return e;
}
/** An English text and its Uzbek, to be put into any element: `button.replaceChildren(...two('Start', 'Boshlash'))` */
export const two = (en: string, uzbek: string, after = false): Node[] => [document.createTextNode(en), uz(uzbek, after)];
