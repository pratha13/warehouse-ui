import { APIRequestContext, Page, expect, request } from '@playwright/test';

export type RoleKey = 'ADMIN' | 'AUDITOR' | 'TECHNICIAN';
export const API = (process.env.API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

export function creds(role: RoleKey) {
  const defaults = { ADMIN: 'demo_admin', AUDITOR: 'demo_auditor', TECHNICIAN: 'demo_technician' };
  const username = process.env[`EVAL_${role}_USERNAME`] || defaults[role];
  const password = process.env[`EVAL_${role}_PASSWORD`];
  if (!password) throw new Error(`Set EVAL_${role}_PASSWORD (disposable local value) to run the tests.`);
  return { username, password };
}

const tokenCache = new Map<RoleKey, string>(); // one API login per role per run keeps us far below the login throttle

export async function apiLogin(role: RoleKey): Promise<{ ctx: APIRequestContext; token: string }> {
  const cached = tokenCache.get(role);
  if (cached) {
    const ctx = await request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Token ${cached}` } });
    return { ctx, token: cached };
  }
  const { username, password } = creds(role);
  const anon = await request.newContext({ baseURL: API });
  const res = await anon.post('/api/auth/login/', { data: { username, password } });
  expect(res.ok(), `API login as ${role}`).toBeTruthy();
  const { token } = await res.json();
  tokenCache.set(role, token);
  await anon.dispose();
  const ctx = await request.newContext({ baseURL: API, extraHTTPHeaders: { Authorization: `Token ${token}` } });
  return { ctx, token };
}

export async function uiLogin(page: Page, role: RoleKey) {
  const { username, password } = creds(role);
  await page.goto('/');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('whoami')).toBeVisible();
}

/** Unique per run, so repeated/parallel-evaluator runs never collide with existing pallets. */
export const uid = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`.toUpperCase();

export async function freeLocation(ctx: APIRequestContext, skip: string[] = []): Promise<string> {
  const wh = await (await ctx.get('/api/warehouse/')).json();
  const cell = wh.locations.find((c: { state: string; code: string }) => c.state === 'free' && !skip.includes(c.code));
  if (!cell) throw new Error('No free storage location available for the test');
  return cell.code;
}

export async function apiLoad(ctx: APIRequestContext, location: string, tag = uid()) {
  const res = await ctx.post('/api/warehouse/load/', {
    data: { number: `E2E-${tag}`, barcode: `BC-${tag}`, product_name: `E2E item ${tag}`, quantity: 7, location },
  });
  expect(res.status(), await res.text()).toBe(201);
  return { number: `E2E-${tag}`, barcode: `BC-${tag}`, product: `E2E item ${tag}`, location };
}

export async function apiUnloadQuiet(ctx: APIRequestContext, location: string) {
  await ctx.post(`/api/locations/${location}/unload/`);
}
