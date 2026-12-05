import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { tokenResponse } from '../test/fixtures';

// The backend has no courses at all (no entity, endpoint or DTO), so /admin/courses says what is missing. It must not
// list, create, edit, archive, assign or enrol anything, and it must not call the server for course data.

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
});

describe('the admin courses page', () => {
  it('is in the admin navigation and says course management is not available yet', async () => {
    const fetchMock = mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByText(en['unavailable.title'])).toBeInTheDocument();
    expect(screen.getByText(en['unavailable.adminCourses'])).toBeInTheDocument();
    for (const key of ['needs.courseRecords', 'needs.courseAssignment', 'needs.courseEnrollment'] as const) {
      expect(screen.getByText(en[key])).toBeInTheDocument();
    }
    const nav = screen.getByRole('navigation', { name: en['nav.main'] });
    const link = within(nav).getByRole('link', { name: en['nav.courses'] });
    expect(link).toHaveAttribute('href', '/admin/courses');
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(fetchMock).not.toHaveBeenCalled(); // nothing is requested: there is no endpoint
  });

  it('offers no create, edit, archive, assign or enrol action and shows no course data', async () => {
    mockApi({});
    renderApp('/admin/courses');
    await screen.findByText(en['unavailable.title']);
    const main = screen.getByRole('main');
    expect(within(main).queryAllByRole('button')).toHaveLength(0);
    expect(within(main).queryAllByRole('link')).toHaveLength(0);
    expect(within(main).queryByRole('table')).not.toBeInTheDocument();
    expect(within(main).queryAllByRole('textbox')).toHaveLength(0);
  });

  it('is in Arabic, right to left', async () => {
    chooseLanguage('ar');
    mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByText(ar['unavailable.adminCourses'])).toBeInTheDocument();
    expect(screen.getByText(ar['needs.courseEnrollment'])).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(within(screen.getByRole('navigation', { name: ar['nav.main'] })).getByRole('link', { name: ar['nav.courses'] })).toBeInTheDocument();
  });
});

describe('who can open it', () => {
  it.each(['Instructor', 'Student'] as const)('a %s is refused', async (role) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role }));
    mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByText(en['access.adminTitle'])).toBeInTheDocument();
    expect(screen.queryByText(en['unavailable.adminCourses'])).not.toBeInTheDocument();
  });

  it('a signed-out visitor is sent to sign-in', async () => {
    tokenStore.clear();
    mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByRole('heading', { name: en['login.title'] })).toBeInTheDocument();
  });
});
