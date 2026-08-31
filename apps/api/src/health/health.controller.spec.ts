import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('reports ok with an ISO timestamp', () => {
    const res = new HealthController().check();
    expect(res.status).toBe('ok');
    expect(Number.isNaN(Date.parse(res.timestamp))).toBe(false);
  });
});
