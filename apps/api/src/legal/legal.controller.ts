import { Controller, Get, Header } from '@nestjs/common';
import { PRIVACY_POLICY } from '@thrumwell/shared';
import { Public } from '../common/public.decorator.js';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Rendered once from the shared policy text, so the app and this page never drift. */
export const PRIVACY_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(PRIVACY_POLICY.title)}</title>
<style>
  body { font: 16px/1.6 -apple-system, Segoe UI, Roboto, sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; color: #202722; }
  h1 { font-size: 26px; } h2 { font-size: 19px; margin-top: 32px; }
</style>
</head>
<body>
<h1>${escape(PRIVACY_POLICY.title)}</h1>
<p><em>Last updated: ${PRIVACY_POLICY.updated}</em></p>
${PRIVACY_POLICY.intro.map((p) => `<p>${escape(p)}</p>`).join('\n')}
${PRIVACY_POLICY.sections
  .map((s) => `<h2>${escape(s.title)}</h2>\n${s.paragraphs.map((p) => `<p>${escape(p)}</p>`).join('\n')}`)
  .join('\n\n')}
</body>
</html>`;

@Public()
@Controller()
export class LegalController {
  @Get('privacy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=3600')
  privacy(): string {
    return PRIVACY_HTML;
  }
}
