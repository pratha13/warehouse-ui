import { expect, test } from '@playwright/test';
import { API, apiLoad, apiLogin, apiUnloadQuiet, creds, freeLocation, uid, uiLogin } from './helpers';

test.describe('technician stock workflow', () => {
  test('loads a pallet through the dialog, sees it on the map, then unloads it', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    const tag = uid();
    try {
      await uiLogin(page, 'TECHNICIAN');
      const before = Number(await page.getByTestId('count-occupied').innerText());
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'free');

      await page.getByRole('button', { name: 'Load pallet' }).first().click();
      const dialog = page.getByTestId('load-dialog');
      await dialog.getByLabel('Pallet number').fill(`e2e-${tag}`);
      await dialog.getByLabel('Barcode').fill(`BC-${tag}`);
      await dialog.getByLabel('Item / product name').fill('Playwright widget');
      await dialog.getByLabel('Quantity').fill('12');
      await dialog.getByLabel('Destination').selectOption(loc);
      await dialog.getByRole('button', { name: 'Load pallet' }).click();

      await expect(page.getByTestId('toast-success').filter({ hasText: `E2E-${tag} loaded to ${loc}` })).toBeVisible();
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'occupied');
      await expect(page.getByTestId('count-occupied')).toHaveText(String(before + 1));
      // loading selects the cell and shows the stored details
      await expect(page.getByTestId('d-number')).toHaveText(`E2E-${tag}`);
      await expect(page.getByTestId('d-barcode')).toHaveText(`BC-${tag}`);
      await expect(page.getByTestId('d-item')).toHaveText('Playwright widget');
      await expect(page.getByTestId('d-qty')).toHaveText('12');

      // the backend, not just the UI, agrees
      const wh = await (await tech.ctx.get('/api/warehouse/')).json();
      expect(wh.locations.find((c: any) => c.code === loc).pallet.number).toBe(`E2E-${tag}`);

      await page.getByRole('button', { name: 'Unload', exact: true }).click();
      await page.getByTestId('confirm-unload').click();
      await expect(page.getByTestId('toast-success').filter({ hasText: 'returned to A1' })).toBeVisible();
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'free');
      await expect(page.getByTestId('count-occupied')).toHaveText(String(before));
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });

  test('rejects an occupied destination and a duplicate pallet number with clear errors', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    const loaded = await apiLoad(tech.ctx, loc);
    const other = await freeLocation(tech.ctx, [loc]);
    try {
      await uiLogin(page, 'TECHNICIAN');
      await page.getByRole('button', { name: 'Load pallet' }).first().click();
      const dialog = page.getByTestId('load-dialog');
      // occupied locations cannot be chosen in the UI
      await expect(dialog.getByRole('option', { name: new RegExp(`^${loc} \\(occupied\\)`) })).toBeDisabled();

      // duplicate pallet number is caught by the server and shown against the field
      await dialog.getByLabel('Pallet number').fill(loaded.number);
      await dialog.getByLabel('Barcode').fill(`OTHER-${uid()}`);
      await dialog.getByLabel('Item / product name').fill('Dup');
      await dialog.getByLabel('Quantity').fill('1');
      await dialog.getByLabel('Destination').selectOption(other);
      await dialog.getByRole('button', { name: 'Load pallet' }).click();
      await expect(page.getByTestId('load-error')).toContainText('already in the warehouse');
      await expect(dialog).toBeVisible(); // dialog stays open so the user can fix it
      await expect(page.getByTestId(`cell-${other}`)).toHaveAttribute('data-state', 'free');

      // client-side validation of quantity
      await dialog.getByLabel('Pallet number').fill(`NEW-${uid()}`);
      await dialog.getByLabel('Quantity').fill('0');
      await dialog.getByRole('button', { name: 'Load pallet' }).click();
      await expect(dialog.getByText('Enter a whole number from 1 to 1,000,000.')).toBeVisible();
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });

  test('a stale map cannot double-book: server answers 409 when another session took the slot', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    try {
      await uiLogin(page, 'TECHNICIAN');
      await page.getByTestId(`cell-${loc}`).click();
      await page.getByRole('button', { name: `Load pallet to ${loc}` }).click();
      const dialog = page.getByTestId('load-dialog');
      await dialog.getByLabel('Pallet number').fill(`RACE-${uid()}`);
      await dialog.getByLabel('Barcode').fill(`RACE-${uid()}`);
      await dialog.getByLabel('Item / product name').fill('Racer');
      await dialog.getByLabel('Quantity').fill('3');
      await apiLoad(tech.ctx, loc); // another session wins the slot while this dialog is open
      await dialog.getByRole('button', { name: 'Load pallet' }).click();
      await expect(page.getByTestId('load-error')).toContainText('already occupied');
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });
});

test.describe('live updates across sessions', () => {
  test('a load made by another session appears within five seconds', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    try {
      await uiLogin(page, 'AUDITOR');
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'free');
      await apiLoad(tech.ctx, loc);
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'occupied', { timeout: 5000 });
      await apiUnloadQuiet(tech.ctx, loc);
      await expect(page.getByTestId(`cell-${loc}`)).toHaveAttribute('data-state', 'free', { timeout: 5000 });
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });
});

test.describe('role-based access (UI and API)', () => {
  test('auditor sees read-only map and dashboard, but no load/unload or user admin', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    const loaded = await apiLoad(tech.ctx, loc);
    try {
      await uiLogin(page, 'AUDITOR');
      await expect(page.getByRole('button', { name: 'Load pallet' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
      await page.getByTestId(`cell-${loc}`).click();
      await expect(page.getByTestId('d-number')).toHaveText(loaded.number);
      await expect(page.getByRole('button', { name: 'Unload', exact: true })).toHaveCount(0);

      // backend enforces it even when the UI is bypassed
      const aud = await apiLogin('AUDITOR');
      expect((await aud.ctx.post(`/api/locations/${loc}/unload/`)).status()).toBe(403);
      expect((await aud.ctx.post('/api/warehouse/load/', { data: { number: 'X', barcode: 'X', product_name: 'X', quantity: 1, location: 'E5' } })).status()).toBe(403);
      expect((await aud.ctx.get('/api/users/')).status()).toBe(403);
      const wh = await (await tech.ctx.get('/api/warehouse/')).json();
      expect(wh.locations.find((c: any) => c.code === loc).state).toBe('occupied'); // untouched
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });

  test('technician cannot open the dashboard or user admin, in the UI or the API', async ({ page }) => {
    await uiLogin(page, 'TECHNICIAN');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/$/); // redirected back to the map
    const tech = await apiLogin('TECHNICIAN');
    expect((await tech.ctx.get('/api/dashboard/')).status()).toBe(403);
    expect((await tech.ctx.get('/api/users/')).status()).toBe(403);
  });

  test('unauthenticated API calls are refused and wrong passwords are rejected', async ({ page, request }) => {
    expect((await request.get(`${API}/api/warehouse/`)).status()).toBe(401);
    await page.goto('/');
    await page.getByLabel('Username').fill(creds('TECHNICIAN').username);
    await page.getByLabel('Password').fill('definitely-wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByTestId('login-error')).toBeVisible();
  });
});

test.describe('auditor dashboard and shuttle', () => {
  test('dashboard shows counts matching the map, a 7-day chart and the pallet table', async ({ page }) => {
    const tech = await apiLogin('TECHNICIAN');
    const loc = await freeLocation(tech.ctx);
    const loaded = await apiLoad(tech.ctx, loc);
    try {
      await uiLogin(page, 'AUDITOR');
      await page.getByRole('link', { name: 'Dashboard' }).click();
      const wh = await (await tech.ctx.get('/api/warehouse/')).json();
      await expect(page.getByTestId('stat-occupied')).toHaveText(String(wh.summary.occupied));
      await expect(page.getByTestId('stat-free')).toHaveText(String(wh.summary.free));
      await expect(page.getByTestId('history-chart')).toBeVisible();
      await expect(page.getByTestId('history-table').locator('tbody tr')).toHaveCount(7);
      await expect(page.getByTestId('history-table')).toContainText('Live (today)');
      await expect(page.getByTestId('pallet-table')).toContainText(loaded.number);
      await expect(page.getByTestId('events')).toContainText(loaded.number);
    } finally {
      await apiUnloadQuiet(tech.ctx, loc);
    }
  });

  test('every role can open the shuttle page', async ({ page }) => {
    await uiLogin(page, 'AUDITOR');
    await page.getByRole('link', { name: 'Shuttle' }).click();
    await expect(page.getByTestId('shuttle-id')).not.toBeEmpty();
    await expect(page.getByTestId('shuttle-status')).toBeVisible();
    await expect(page.getByTestId('shuttle-battery')).toHaveText(/^\d{1,3}%$/);
  });
});

test.describe('admin user management', () => {
  test('admin creates a technician, who can sign in; removing access blocks them', async ({ page, browser }) => {
    const name = `e2e_user_${uid().toLowerCase()}`;
    const password = `Pw-${uid()}-secret`;
    await uiLogin(page, 'ADMIN');
    await page.getByRole('link', { name: 'Users' }).click();
    const form = page.getByTestId('create-user');
    await form.getByLabel('Username').fill(name);
    await form.getByLabel('Password').fill(password);
    await form.getByLabel('Role').selectOption('technician');
    await form.getByRole('button', { name: 'Create user' }).click();
    const row = page.getByTestId(`user-row-${name}`);
    await expect(row).toBeVisible();

    // new user signs in in a separate browser context and sees technician controls
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    await p2.goto('/');
    await p2.getByLabel('Username').fill(name);
    await p2.getByLabel('Password').fill(password);
    await p2.getByRole('button', { name: 'Sign in' }).click();
    await expect(p2.getByTestId('role')).toHaveText('technician');
    await expect(p2.getByRole('button', { name: 'Load pallet' }).first()).toBeVisible();

    // weak password reset is refused; role change works
    await row.getByRole('button', { name: 'Reset password' }).click();
    await row.getByLabel(`New password for ${name}`).fill('short');
    await row.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByTestId('toast-error')).toBeVisible();
    await row.getByLabel(`Role for ${name}`).selectOption('auditor');
    await expect(page.getByTestId('toast-success').last()).toContainText('is now auditor');

    // remove access: existing session is revoked and login fails
    page.once('dialog', (d) => d.accept());
    await row.getByRole('button', { name: 'Remove access' }).click();
    await expect(row).toContainText('Removed');
    await p2.reload();
    await expect(p2.getByRole('button', { name: 'Sign in' })).toBeVisible();
    await p2.getByLabel('Username').fill(name);
    await p2.getByLabel('Password').fill(password);
    await p2.getByRole('button', { name: 'Sign in' }).click();
    await expect(p2.getByTestId('login-error')).toBeVisible();
    await ctx2.close();
  });
});

test.describe('mobile layout', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('map fits a phone screen without horizontal scrolling and cells stay tappable', async ({ page }) => {
    await uiLogin(page, 'TECHNICIAN');
    await expect(page.getByTestId('cell-A1')).toHaveAttribute('data-state', 'transfer');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByTestId('cell-E5').boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    expect(box!.width).toBeGreaterThanOrEqual(40);
    await page.getByTestId('cell-A1').click();
    await expect(page.getByTestId('details')).toContainText('Transfer point');
  });
});
