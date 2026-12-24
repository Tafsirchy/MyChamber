import { expect, test, type Page } from '@playwright/test';

interface ErrorCollector {
  pageErrors: string[];
  consoleErrors: string[];
  assertClean: () => void;
}

function attachErrorCollectors(page: Page): ErrorCollector {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  return {
    pageErrors,
    consoleErrors,
    assertClean: () => {
      expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual(
        [],
      );
      expect(
        consoleErrors,
        `Console errors: ${consoleErrors.join(' | ')}`,
      ).toEqual([]);
    },
  };
}

async function assertZeroHorizontalOverflow(
  page: Page,
  routeLabel: string,
): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected on ${routeLabel}: scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function signInAsRole(page: Page, roleHeading: RegExp): Promise<void> {
  await page.goto('/panel/login', { waitUntil: 'networkidle' });
  const roleCard = page.locator('article').filter({ hasText: roleHeading });
  await expect(roleCard).toBeVisible();
  await roleCard.getByRole('button', { name: /Sign In as Role/i }).click();
  await page.waitForURL('**/panel/today');
  await page.waitForLoadState('networkidle');
}

const VALID_TEST_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
  'utf8',
);

test.describe.serial('MyChamber Full End-to-End Lifecycle', () => {
  const bookedPatientName = 'E2E Test Patient';
  const bookedPatientPhone = '01788990011';
  const doorWalkInName = 'Door QR Walkin Patient';
  const doorWalkInPhone = '01766554433';

  test('1. Patient Site (360x800 & 1280x800): trust badges, Coral CTA, EN <-> বাংলা toggle, and zero overflow on public routes', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    // Mobile 360x800 verification
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByText('DEMO', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/A-00000-DEMO/).first()).toBeVisible();

    // Primary Coral CTA on Home
    const coralGetSerial = page.locator('a[class*="bg-[var(--action)]"]');
    await expect(coralGetSerial.first()).toBeVisible();
    await expect(coralGetSerial.first()).toContainText(/Get my serial/i);

    await assertZeroHorizontalOverflow(page, '/ (360x800)');

    // Toggle EN -> বাংলা cleanly
    await page
      .getByRole('banner')
      .getByRole('button', { name: /Switch to Bangla/i })
      .click();
    await expect(
      page.getByRole('heading', { name: /ডা\. রফিকুল হাসান/ }),
    ).toBeVisible();
    await expect(coralGetSerial.first()).toContainText(/সিরিয়াল নিন|সিরিয়াল নিন/);
    await assertZeroHorizontalOverflow(page, '/ [bn] (360x800)');

    // Toggle বাংলা -> EN cleanly
    await page
      .getByRole('banner')
      .getByRole('button', { name: /Switch to English/i })
      .click();
    await expect(
      page.getByRole('heading', { name: /Dr\. Rafiqul Hasan/ }),
    ).toBeVisible();

    // Verify footer utility controls render without Coral buttons
    const footer = page.getByRole('contentinfo');
    await expect(
      footer.getByRole('button', { name: /Switch to Bangla/i }),
    ).toBeVisible();
    await expect(
      footer.getByRole('button', { name: /^Track$/i }),
    ).toBeVisible();
    await expect(
      footer.locator(
        'button[class*="bg-[var(--action)]"], a[class*="bg-[var(--action)]"]',
      ),
    ).toHaveCount(0);

    // Verify /about, /services, /articles, /schedule, /card, /privacy at 360x800 zero overflow
    for (const publicRoute of [
      '/about',
      '/services',
      '/articles',
      '/articles/understanding-blood-pressure-readings-at-home',
      '/schedule',
      '/card',
      '/privacy',
    ]) {
      await page.goto(publicRoute, { waitUntil: 'networkidle' });
      await assertZeroHorizontalOverflow(page, `${publicRoute} (360x800)`);
    }

    // Desktop 1280x800 verification on /
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByText(/A-00000-DEMO/).first()).toBeVisible();
    await expect(coralGetSerial.first()).toContainText(/Get my serial/i);
    await assertZeroHorizontalOverflow(page, '/ (1280x800)');

    // Clicking the header logo triggers a full page reload to /
    await page.evaluate(() => {
      (window as Window & { __logoReloadCheck?: boolean }).__logoReloadCheck =
        true;
    });
    await Promise.all([
      page.waitForEvent('load'),
      page
        .getByRole('banner')
        .getByRole('link', { name: /Dr\. Rafiqul Hasan/i })
        .click(),
    ]);
    await page.waitForLoadState('networkidle');
    const markerSurvived = await page.evaluate(
      () =>
        Boolean(
          (window as Window & { __logoReloadCheck?: boolean })
            .__logoReloadCheck,
        ),
    );
    expect(markerSurvived).toBe(false);

    errors.assertClean();
  });

  test('2. Online Booking (/book) + Live Tracker (/booking/[token]) + Private PDF Report Upload', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/book', { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(page, '/book (360x800)');

    // Step 1: Select Chamber & Slot (Al-Shifa is selected by default with open session)
    await page
      .getByRole('button', { name: /Continue to Patient Details/i })
      .click();

    // Step 2: Fill Patient Details
    await page.locator('#booking-patient-name').fill(bookedPatientName);
    await page.locator('#booking-age').fill('34');
    await page.locator('#booking-phone').fill(bookedPatientPhone);
    await page
      .getByRole('checkbox', { name: /Privacy Notice/i })
      .check();

    await page.getByRole('button', { name: /Send OTP & Continue/i }).click();

    // Step 3: Open Simulated SMS Preview, apply demo OTP code, confirm serial
    await expect(
      page.getByRole('heading', { name: /Verify OTP & Confirm Serial/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /View Demo SMS/i }).click();
    await expect(
      page.getByRole('dialog', { name: /Simulated SMS Preview/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Use This Code/i }).click();

    // Verify single Coral confirm button on /book Step 3
    const confirmBtn = page.getByRole('button', {
      name: /Confirm & Get My Serial/i,
    });
    await expect(confirmBtn).toBeVisible();
    await confirmBtn.click();

    // Confirmation ticket shown -> navigate to /booking/[token]
    await expect(
      page.getByRole('heading', { name: /Your Serial is Confirmed/i }),
    ).toBeVisible();
    const trackLink = page.getByRole('link', { name: /Track Live Queue/i });
    await expect(trackLink).toBeVisible();
    await trackLink.click();

    await page.waitForURL('**/booking/**');
    await page.waitForLoadState('networkidle');

    // Verify Live Tracker serial & explicit wait-time estimate disclaimer
    await expect(
      page.getByRole('heading', { name: /Live Serial Tracker/i }),
    ).toBeVisible();
    await expect(page.getByText('Your Serial', { exact: true })).toBeVisible();
    await expect(
      page.getByText(
        /Estimated time only — actual consultation time varies by patient/i,
      ),
    ).toBeVisible();

    // Upload valid test-report.pdf via signed private upload flow
    await page.locator('#lab-report-file-input').setInputFiles({
      name: 'test-report.pdf',
      mimeType: 'application/pdf',
      buffer: VALID_TEST_PDF_BUFFER,
    });
    await page.getByRole('button', { name: /Upload Report/i }).click();

    await expect(
      page.getByText(/test-report\.pdf.*uploaded privately/i),
    ).toBeVisible();
    await expect(
      page
        .locator('[data-testid="patient-report-upload-card"] ul li')
        .filter({ hasText: 'test-report.pdf' }),
    ).toBeVisible();

    errors.assertClean();
  });

  test('3. Waiting-Room TV Privacy (/queue): shows serial numbers only, NEVER patient names or phones', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/queue', { waitUntil: 'networkidle' });

    // Active serial number must be rendered
    await expect(page.getByText(/#\d+/).first()).toBeVisible();

    // Full body text must NEVER leak booked or seeded patient names or phones
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain(bookedPatientName);
    expect(bodyText).not.toContain(bookedPatientPhone);
    expect(bodyText).not.toContain('01711000001');
    expect(bodyText).not.toContain('Mahmudul Hasan');
    expect(bodyText).not.toContain('Nasrin Akter');

    errors.assertClean();
  });

  test('4. Door QR Walk-In (/door/al-shifa-personal-chamber): zero overflow at 360px and walk-in submit without OTP', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/door/al-shifa-personal-chamber', {
      waitUntil: 'networkidle',
    });
    await assertZeroHorizontalOverflow(
      page,
      '/door/al-shifa-personal-chamber (360x800)',
    );

    await expect(
      page.getByRole('heading', { name: /Al-Shifa Personal Chamber/i }),
    ).toBeVisible();

    await page.locator('#door-patient-name').fill(doorWalkInName);
    await page.locator('#door-patient-age').fill('41');
    await page.locator('#door-patient-phone').fill(doorWalkInPhone);
    await page
      .getByRole('checkbox', { name: /consent to storing my details/i })
      .check();

    // No OTP field exists; submit directly
    await page
      .getByRole('button', { name: /Request Walk-In Serial/i })
      .click();

    await expect(
      page.getByRole('heading', { name: /Walk-In Request Submitted/i }),
    ).toBeVisible();
    await expect(page.getByText(/Pending Assistant Approval/i)).toBeVisible();

    errors.assertClean();
  });

  test('5. Assistant Workhouse (/panel/login -> /panel/today, /panel/print, /panel/patients)', async ({
    page,
  }) => {
    const errors = attachErrorCollectors(page);

    // Verify /panel/login zero overflow at 360x800
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/panel/login', { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(page, '/panel/login (360x800)');

    // Sign in as Assistant — Al-Shifa Chamber
    await signInAsRole(page, /Assistant — Al-Shifa Chamber/i);
    await assertZeroHorizontalOverflow(page, '/panel/today (360x800)');

    // Verify Next is the SOLE Coral (bg-[var(--action)]) button on /panel/today
    const coralButtons = page.locator(
      'button[class*="bg-[var(--action)]"], a[class*="bg-[var(--action)]"]',
    );
    await expect(coralButtons).toHaveCount(1);
    await expect(coralButtons.first()).toContainText(/Next/i);

    // Approve pending Door QR walk-in request
    const doorStrip = page.getByTestId('door-qr-approval-strip');
    await expect(doorStrip).toBeVisible();
    const walkInRow = doorStrip.locator('li').filter({ hasText: doorWalkInName });
    await expect(walkInRow).toBeVisible();
    await walkInRow.getByRole('button', { name: /^Approve$/i }).click();

    await expect(
      page.getByText(new RegExp(`Approved ${doorWalkInName}`, 'i')),
    ).toBeVisible();

    // Click Coral Next button and verify queue advances
    await coralButtons.first().click();
    await expect(
      page.getByText(/Called serial #|marked done/i).first(),
    ).toBeVisible();

    // Visit /panel/print and verify A4 / Slips / Door QR Poster toggles
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/panel/print', { waitUntil: 'networkidle' });
    const a4Btn = page.getByRole('button', { name: /A4 Full Day List/i });
    const slipsBtn = page.getByRole('button', { name: /Small Serial Slips/i });
    const doorPosterBtn = page.getByRole('button', { name: /Door QR Poster/i });

    await expect(a4Btn).toHaveAttribute('aria-pressed', 'true');
    await slipsBtn.click();
    await expect(slipsBtn).toHaveAttribute('aria-pressed', 'true');
    await doorPosterBtn.click();
    await expect(doorPosterBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('print-door-qr-poster')).toBeVisible();

    // Visit /panel/patients and verify family members sharing 01711000001
    await page.goto('/panel/patients', { waitUntil: 'networkidle' });
    const searchInput = page.getByRole('searchbox');
    await searchInput.fill('01711000001');
    await page.getByRole('button', { name: /^Search$/i }).click();
    await expect(page.getByText('PAT-0001')).toBeVisible();
    await expect(page.getByText('PAT-0002')).toBeVisible();

    errors.assertClean();
  });

  test('6. Doctor Studio (/panel/doctor, /panel/schedule, /panel/leave, /panel/settings, /panel/content) & Theme Persistence', async ({
    page,
    browser,
  }) => {
    const errors = attachErrorCollectors(page);

    // Sign in as Doctor
    await page.setViewportSize({ width: 360, height: 800 });
    await signInAsRole(page, /Doctor \(All Chambers\)/i);

    // Visit /panel/doctor at 360x800: verify zero overflow and ZERO Coral buttons
    await page.goto('/panel/doctor', { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(page, '/panel/doctor (360x800)');

    const doctorCoralElements = page.locator(
      'button[class*="bg-[var(--action)]"], a[class*="bg-[var(--action)]"]',
    );
    await expect(doctorCoralElements).toHaveCount(0);

    // Visit /panel/schedule, /panel/leave, /panel/settings at 360x800 and 1280x800
    for (const route of ['/panel/schedule', '/panel/leave', '/panel/settings']) {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(route, { waitUntil: 'networkidle' });
      await assertZeroHorizontalOverflow(page, `${route} (360x800)`);
      await expect(
        page.locator(
          'button[class*="bg-[var(--action)]"], a[class*="bg-[var(--action)]"]',
        ),
        `Zero Coral interactive buttons allowed on ${route}`,
      ).toHaveCount(0);
    }

    // Switch theme preset to blue on /panel/content (also assert zero overflow at 360x800)
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/panel/content', { waitUntil: 'networkidle' });
    await assertZeroHorizontalOverflow(page, '/panel/content (360x800)');
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(
      page.locator(
        'button[class*="bg-[var(--action)]"], a[class*="bg-[var(--action)]"]',
      ),
    ).toHaveCount(0);

    await page.getByTestId('theme-preset-blue').click();
    await expect(page.getByTestId('theme-preset-blue')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('status')).toBeVisible();

    // Confirm data-theme="blue" persists onto / for a fresh cookieless visitor while keeping --action: #C2492F
    const freshContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    try {
      const freshPage = await freshContext.newPage();
      await freshPage.goto('/', { waitUntil: 'networkidle' });
      const freshThemeCheck = await freshPage.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        actionColor: getComputedStyle(document.documentElement)
          .getPropertyValue('--action')
          .trim()
          .toUpperCase(),
      }));
      expect(freshThemeCheck.theme).toBe('blue');
      expect(freshThemeCheck.actionColor).toBe('#C2492F');
    } finally {
      await freshContext.close();
    }

    // Also confirm on doctor's own browser navigating to /
    await page.goto('/', { waitUntil: 'networkidle' });
    const blueThemeCheck = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      actionColor: getComputedStyle(document.documentElement)
        .getPropertyValue('--action')
        .trim()
        .toUpperCase(),
    }));
    expect(blueThemeCheck.theme).toBe('blue');
    expect(blueThemeCheck.actionColor).toBe('#C2492F');

    // Restore teal preset on /panel/content and confirm persistence on /
    await page.goto('/panel/content', { waitUntil: 'networkidle' });
    await page.getByTestId('theme-preset-teal').click();
    await expect(page.getByTestId('theme-preset-teal')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.goto('/', { waitUntil: 'networkidle' });
    const tealThemeCheck = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      actionColor: getComputedStyle(document.documentElement)
        .getPropertyValue('--action')
        .trim()
        .toUpperCase(),
    }));
    expect(tealThemeCheck.theme).toBe('teal');
    expect(tealThemeCheck.actionColor).toBe('#C2492F');

    errors.assertClean();
  });
});
