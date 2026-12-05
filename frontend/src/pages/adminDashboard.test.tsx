import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { jsonResponse, problem, tokenResponse } from '../test/fixtures';

// The Admin dashboard shows only what GET /api/admin/accounts can tell: totals of instructors, students and
// deactivated accounts. Anything else the backend cannot provide yet is said to be unavailable, never shown as 0.

const LIST = 'GET /api/admin/accounts';
const page = (totalCount: number) => jsonResponse(200, { items: [], page: 1, pageSize: 1, totalCount });
const urls = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.map(([url]) => String(url));

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
});

describe('the admin dashboard', () => {
  it('is the admin home and shows the real totals, each linking to the filtered list', async () => {
    const fetchMock = mockApi({ [LIST]: [() => page(4), () => page(120), () => page(7)] });
    renderApp('/');
    expect(await screen.findByTestId('dash-instructors')).toHaveTextContent('4');
    expect(screen.getByTestId('dash-students')).toHaveTextContent('120');
    expect(screen.getByTestId('dash-deactivated')).toHaveTextContent('7');
    expect(screen.getByTestId('dash-students')).toHaveAttribute('href', '/admin/accounts?role=Student');
    expect(callsTo(fetchMock, LIST)).toHaveLength(3);
    expect(urls(fetchMock).sort()).toEqual([
      '/api/admin/accounts?role=Instructor&pageSize=1',
      '/api/admin/accounts?role=Student&pageSize=1',
      '/api/admin/accounts?status=Deactivated&pageSize=1',
    ]);
  });

  it('says what is not available yet instead of inventing numbers', async () => {
    mockApi({ [LIST]: [() => page(0), () => page(0), () => page(0)] });
    renderApp('/admin');
    expect(await screen.findByText(en['admin.dash.pendingTitle'])).toBeInTheDocument();
    expect(screen.queryByText(/Courses/i, { selector: '.stat-card-head' })).not.toBeInTheDocument();
  });

  it('shows an error with a retry, never zeros, when the totals cannot be loaded', async () => {
    mockApi({ [LIST]: [() => problem(500, undefined, 'boom'), () => page(1), () => page(1)] });
    renderApp('/admin');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.queryByTestId('dash-instructors')).not.toBeInTheDocument();
  });

  it('is in Arabic, right to left', async () => {
    chooseLanguage('ar');
    mockApi({ [LIST]: [() => page(1), () => page(2), () => page(3)] });
    renderApp('/admin');
    expect(await screen.findByText(ar['admin.dash.pendingTitle'])).toBeInTheDocument();
    expect(screen.getByTestId('dash-students')).toHaveTextContent(ar['admin.dash.students']);
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});
