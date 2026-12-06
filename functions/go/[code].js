// Cloudflare Pages Function: the same tracked links as /q/<code>, at /go/<code>.
//
// Facebook was turned away from /q/ links while robots.txt still disallowed /q/, and Facebook can keep
// an old robots.txt for up to 24 hours. /go/ was never disallowed for link-preview crawlers, so links
// shared online use novakgs.com/go/<code>. Same codes, same logging, same admin page rows as /q/.
export { onRequest } from '../q/[code].js';
