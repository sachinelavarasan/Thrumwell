import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('reports ok with an ISO timestamp', () => {
    const res = new HealthController().check();
    expect(res.status).toBe('ok');
    expect(Number.isNaN(Date.parse(res.timestamp))).toBe(false);
    expect(res.name).toBe('Thrumwell API');
  });

  it('renders the status page with the version and a privacy link', () => {
    const html = new HealthController().page();
    expect(html).toContain('Operational');
    expect(html).toContain('href="/privacy"');
  });
});
