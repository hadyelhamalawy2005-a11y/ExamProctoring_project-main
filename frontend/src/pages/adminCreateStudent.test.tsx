import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { en } from '../i18n/en';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { jsonResponse, tokenResponse } from '../test/fixtures';

// Administrator: create a student through POST /api/admin/students (Phase 11). The form sends fullName, academicId and
// nationalIdNumber; the email is built by the server from the Academic ID and the university domain, so it is not sent.
// Photos are optional. These tests use fixtures; they do not prove the real server accepted anything.

const createdStudent = {
  id: 's9',
  fullName: 'New Student',
  email: '2024001@university.example',
  role: 'Student',
  academicId: '2024001',
  accountStatus: 'Active',
  initialPassword: 'national_id',
  subjectId: null,
};

const NATIONAL_NUMBER = '29801011234567';

const fill = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(await screen.findByLabelText(en['reg.fullName']), 'New Student');
  await user.type(screen.getByLabelText(en['admin.academicId']), '2024001');
  await user.type(document.getElementById('national-id-number') as HTMLInputElement, NATIONAL_NUMBER);
};

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
});

describe('creating a student', () => {
  it('offers the Academic ID and the National ID number, and no email field', async () => {
    mockApi({ 'GET /api/admin/subjects': [() => jsonResponse(200, { items: [], page: 1, pageSize: 100, totalCount: 0 })] });
    renderApp('/admin/students/new');
    expect(await screen.findByLabelText(en['admin.academicId'])).toBeInTheDocument();
    expect(document.getElementById('national-id-number')).toBeInTheDocument();
    expect(screen.queryByLabelText(en['reg.email'])).not.toBeInTheDocument();
  });

  it('requires the Academic ID and the National ID number before sending anything', async () => {
    const fetchMock = mockApi({ 'GET /api/admin/subjects': [() => jsonResponse(200, { items: [], page: 1, pageSize: 100, totalCount: 0 })] });
    const user = userEvent.setup();
    renderApp('/admin/students/new');
    await user.click(await screen.findByRole('button', { name: en['admin.createStudent.submit'] }));
    expect(await screen.findByText(en['val.academicIdRequired'])).toBeInTheDocument();
    expect(screen.getByText(en['val.nationalIdNumberRequired'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/students')).toHaveLength(0);
  });

  it('posts multipart form data and shows how the student gets the first password', async () => {
    const fetchMock = mockApi({
      'GET /api/admin/subjects': [() => jsonResponse(200, { items: [], page: 1, pageSize: 100, totalCount: 0 })],
      'POST /api/admin/students': [() => jsonResponse(201, createdStudent)],
    });
    const user = userEvent.setup();
    renderApp('/admin/students/new');
    await fill(user);
    await user.click(screen.getByRole('button', { name: en['admin.createStudent.submit'] }));

    expect(await screen.findByText(en['admin.createStudent.createdTitle'])).toBeInTheDocument();
    const [call] = callsTo(fetchMock, 'POST /api/admin/students');
    const body = call[1]?.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('fullName')).toBe('New Student');
    expect(body.get('academicId')).toBe('2024001');
    expect(body.get('nationalIdNumber')).toBe(NATIONAL_NUMBER);
    expect(body.get('email')).toBeNull();
    expect(screen.getByText(`(${createdStudent.email})`)).toBeInTheDocument();
    expect(screen.getByText(en['admin.initialPassword.national_id'])).toBeInTheDocument();
  });
});
