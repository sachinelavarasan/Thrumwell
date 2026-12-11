import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../common/public.decorator.js';

export interface HealthStatus {
  name: string;
  status: 'ok';
  version: string;
  commit: string | null;
  timestamp: string;
}

export function healthStatus(): HealthStatus {
  return {
    name: 'Thrumwell API',
    status: 'ok',
    version: process.env.npm_package_version ?? '0.0.1',
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    timestamp: new Date().toISOString(),
  };
}

/** The page at `/`: the same facts as `/health`, readable in a browser. Dark, like the app. */
export function renderStatusPage(s: HealthStatus = healthStatus()): string {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#7C857F;">${label}</td><td style="padding:6px 0;text-align:right;">${value}</td></tr>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${s.name}</title>
</head>
<body style="margin:0;background:#080909;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
  <main style="max-width:420px;width:100%;margin:24px;background:#111413;border:1px solid #1F2522;border-radius:16px;padding:32px;">
    <span style="font-size:18px;font-weight:700;color:#8CCBA4;">${s.name}</span>
    <div style="margin-top:16px;display:flex;align-items:center;gap:8px;">
      <span style="width:8px;height:8px;border-radius:50%;background:#8CCBA4;display:inline-block;"></span>
      <span style="color:#EEF2EF;font-size:15px;font-weight:600;">Operational</span>
    </div>
    <table style="margin-top:20px;width:100%;font-size:13px;color:#C4CBC6;border-collapse:collapse;">
      ${row('Version', s.version)}
      ${s.commit ? row('Build', s.commit) : ''}
      ${row('Server time', s.timestamp)}
    </table>
    <a href="/privacy" style="margin-top:24px;display:block;text-align:center;background:#8CCBA4;color:#080909;text-decoration:none;font-size:14px;font-weight:600;padding:12px;border-radius:10px;">Privacy policy</a>
  </main>
</body>
</html>`;
}

@Public()
@Controller()
export class HealthController {
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  page(): string {
    return renderStatusPage();
  }

  @Get('health')
  @Header('Cache-Control', 'no-store')
  check(): HealthStatus {
    return healthStatus();
  }
}
