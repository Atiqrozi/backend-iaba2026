import { filterXSS } from 'xss';

export function sanitizeEmailTemplate(template: string) {
  return filterXSS(template, {
    whiteList: {
      p: [],
      div: [],
      br: [],
      strong: [],
      b: [],
      em: [],
      i: [],
      u: [],
      ul: [],
      ol: [],
      li: [],
      h1: [],
      h2: [],
      h3: [],
      blockquote: [],
      a: ['href'],
    },
    stripIgnoreTag: true,
    stripIgnoreTagBody: ['script', 'style', 'iframe', 'object', 'embed', 'textarea', 'noscript'],
  });
}
