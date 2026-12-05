import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { jsonResponse, problem, tokenResponse } from '../test/fixtures';
import type { AccountSummary } from '../types/api';

// Admin Student Management: the students of GET /api/admin/accounts?role=Student. Search, IDs, enrolment and Excel import
// do not exist in the backend, so none is offered as working.

const LIST = 'GET /api/admin/accounts';
const student = (patch: Partial<AccountSummary> = {}): AccountSummary => ({
  id: 's1',
  fullName: 'Sara Ali',
  email: 'sara@example.test',
  role: 'Student',
  accountStatus: 'Active',
  mustChangePassword: false,
  temporaryPasswordExpiresAt: null,
  isLockedOut: false,
  createdAt: '2030-01-01T09:00:00+00:00',
  lastLoginAt: null,
  statusChangedAt: null,
  statusReason: null,
  ...patch,
});
const page = (items: AccountSummary[], extra: Partial<{ page: number; totalCount: number }> = {}) =>
  jsonResponse(200, { items, page: extra.page ?? 1, pageSize: 20, totalCount: extra.totalCount ?? items.length });
const urls = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.map(([url]) => String(url));

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
});

describe('the students page', () => {
  it('is in the admin navigation and lists only students from the API', async () => {
    const fetchMock = mockApi({ [LIST]: [() => page([student(), student({ id: 's2', fullName: 'Omar K', accountStatus: 'Deactivated', isLockedOut: true })])] });
    renderApp('/admin/students');
    const sara = await screen.findByRole('link', { name: /Sara Ali/ });
    expect(sara).toHaveAttribute('href', '/admin/accounts/s1');
    expect(within(sara).getByText('sara@example.test')).toBeInTheDocument();
    expect(within(sara).getByText('Active')).toBeInTheDocument();
    expect(within(sara).getByText(new RegExp(en['admin.list.never']))).toBeInTheDocument();
    const omar = screen.getByRole('link', { name: /Omar K/ });
    expect(within(omar).getByText('Deactivated')).toBeInTheDocument();
    expect(within(omar).getByText(en['admin.detail.lockedOut'])).toBeInTheDocument();
    expect(urls(fetchMock)[0]).toBe('/api/admin/accounts?role=Student&page=1&pageSize=20');
    expect(screen.getByTestId('students-total')).toHaveTextContent('2 students');
    const nav = screen.getByRole('navigation', { name: en['nav.main'] });
    expect(within(nav).getByRole('link', { name: en['nav.students'] })).toHaveAttribute('aria-current', 'page');
  });

  it('offers adding a student, and says the Excel import is not available (nothing is uploaded)', async () => {
    mockApi({ [LIST]: [() => page([student()])] });
    renderApp('/admin/students');
    expect(await screen.findByRole('link', { name: en['admin.list.newStudent'] })).toHaveAttribute('href', '/admin/students/new');
    const excel = screen.getByTestId('excel-import');
    expect(within(excel).getByRole('button', { name: en['admin.students.importButton'] })).toBeDisabled();
    expect(within(excel).getByText(en['admin.students.importUnavailable'])).toBeInTheDocument();
    expect(excel.querySelector('input[type="file"]')).toBeNull();
  });

  it('has no search box (the backend has no search parameter)', async () => {
    mockApi({ [LIST]: [() => page([student()])] });
    renderApp('/admin/students');
    await screen.findByRole('link', { name: /Sara Ali/ });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows a loading state, then an empty state', async () => {
    mockApi({ [LIST]: [() => page([])] });
    renderApp('/admin/students');
    expect(screen.getByText(en['admin.students.loading'])).toBeInTheDocument();
    expect(await screen.findByText(en['admin.students.emptyNone'])).toBeInTheDocument();
  });

  it('filters by status through the backend and returns to page 1; the empty filtered state is specific', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [LIST]: [() => page([student()]), () => page([])] });
    renderApp('/admin/students?page=3');
    await screen.findByRole('link', { name: /Sara Ali/ });
    expect(urls(fetchMock)[0]).toBe('/api/admin/accounts?role=Student&page=3&pageSize=20');
    await user.click(within(screen.getByRole('group', { name: en['admin.list.status'] })).getByRole('button', { name: 'Deactivated' }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/admin/accounts?role=Student&status=Deactivated&page=1&pageSize=20'));
    expect(await screen.findByText(en['admin.students.emptyFiltered'])).toBeInTheDocument();
  });

  it('pages through the list with the real page, size and total', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [LIST]: [() => page([student()], { page: 1, totalCount: 45 }), () => page([student({ id: 's9', fullName: 'Page Two' })], { page: 2, totalCount: 45 })] });
    renderApp('/admin/students');
    expect(await screen.findByText('1–20 of 45')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('link', { name: /Page Two/ })).toBeInTheDocument();
    expect(urls(fetchMock).at(-1)).toBe('/api/admin/accounts?role=Student&page=2&pageSize=20');
  });

  it('an error is shown as an error with a retry, never as an empty list', async () => {
    const user = userEvent.setup();
    mockApi({ [LIST]: [() => problem(500, undefined, 'boom'), () => page([student()])] });
    renderApp('/admin/students');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.queryByText(en['admin.students.emptyNone'])).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByRole('link', { name: /Sara Ali/ })).toBeInTheDocument();
  });

  it('in Arabic: right to left with Arabic text', async () => {
    chooseLanguage('ar');
    mockApi({ [LIST]: [() => page([student()])] });
    renderApp('/admin/students');
    expect(await screen.findByRole('link', { name: /Sara Ali/ })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(screen.getByText(ar['admin.students.importUnavailable'])).toBeInTheDocument();
    expect(screen.getByTestId('students-total')).toHaveTextContent('1 طالب');
  });
});

describe('who can open it', () => {
  it.each(['Instructor', 'Student'] as const)('a %s is refused and no student is requested', async (role) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role }));
    const fetchMock = mockApi({});
    renderApp('/admin/students');
    expect(await screen.findByText(en['access.adminTitle'])).toBeInTheDocument();
    expect(callsTo(fetchMock, LIST)).toHaveLength(0);
  });

  it('a signed-out visitor is sent to sign-in', async () => {
    tokenStore.clear();
    mockApi({});
    renderApp('/admin/students');
    expect(await screen.findByRole('heading', { name: en['login.title'] })).toBeInTheDocument();
  });
});
