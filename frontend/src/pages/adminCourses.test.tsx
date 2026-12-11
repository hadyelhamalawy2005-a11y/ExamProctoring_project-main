import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { jsonResponse, problem, tokenResponse } from '../test/fixtures';
import type { AccountSummary, GroupDetail, GroupSummary, Person, SubjectDetail, SubjectSummary } from '../types/api';

// Admin courses (backend "subjects") and groups, against fixtures shaped like AcademicDtos.cs. Nothing here proves the
// real server; it proves what the screens send and how they show what the API answers.

const SUBJECTS = 'GET /api/admin/subjects';
const SUBJECT = 'GET /api/admin/subjects/c1';
const ACCOUNTS = 'GET /api/admin/accounts';

const sara: Person = { id: 'p-sara', fullName: 'Sara Ali', email: 'sara@example.test' };
const omar: Person = { id: 'p-omar', fullName: 'Omar K', email: 'omar@example.test' };
const lina: Person = { id: 'p-lina', fullName: 'Lina M', email: 'lina@example.test' };

const summary = (patch: Partial<SubjectSummary> = {}): SubjectSummary => ({
  id: 'c1',
  name: 'Databases',
  code: 'CS-201',
  description: 'Relational design',
  instructorCount: 2,
  studentCount: 30,
  createdAt: '2030-01-01T09:00:00+00:00',
  academicYear: '2030/2031',
  semester: 'Fall',
  status: 'Active',
  updatedAt: '2030-01-01T09:00:00+00:00',
  archivedAt: null,
  responsibleInstructorId: sara.id,
  ...patch,
});
const detail = (patch: Partial<SubjectDetail> = {}): SubjectDetail => ({
  id: 'c1',
  name: 'Databases',
  code: 'CS-201',
  description: 'Relational design',
  createdAt: '2030-01-01T09:00:00+00:00',
  instructors: [sara, omar],
  students: [lina],
  academicYear: '2030/2031',
  semester: 'Fall',
  status: 'Active',
  updatedAt: '2030-01-01T09:00:00+00:00',
  archivedAt: null,
  responsibleInstructor: sara,
  ...patch,
});
const group = (patch: Partial<GroupSummary> = {}): GroupSummary => ({
  id: 'g1',
  name: 'Group A',
  subjectId: 'c1',
  subjectName: 'Databases',
  instructorCount: 1,
  studentCount: 12,
  createdAt: '2030-01-01T09:00:00+00:00',
  ...patch,
});
const groupDetail = (patch: Partial<GroupDetail> = {}): GroupDetail => ({
  id: 'g1',
  name: 'Group A',
  subjectId: 'c1',
  subjectName: 'Databases',
  createdAt: '2030-01-01T09:00:00+00:00',
  instructors: [sara],
  students: [lina],
  ...patch,
});
const page = <T,>(items: T[], extra: Partial<{ page: number; totalCount: number }> = {}) =>
  jsonResponse(200, { items, page: extra.page ?? 1, pageSize: 20, totalCount: extra.totalCount ?? items.length });
const account = (person: Person, role: 'Student' | 'Instructor'): AccountSummary => ({
  id: person.id,
  fullName: person.fullName,
  email: person.email,
  role,
  accountStatus: 'Active',
  mustChangePassword: false,
  temporaryPasswordExpiresAt: null,
  isLockedOut: false,
  createdAt: '2030-01-01T09:00:00+00:00',
  lastLoginAt: null,
  statusChangedAt: null,
  statusReason: null,
});

const urls = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.map(([url]) => String(url));
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string) as Record<string, unknown>;

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
});

describe('the course list', () => {
  it('lists the courses of the API with their code, status, year, semester and member counts', async () => {
    const fetchMock = mockApi({ [SUBJECTS]: [() => page([summary(), summary({ id: 'c2', name: 'Networks', code: null, status: 'Archived', academicYear: null, semester: null })])] });
    renderApp('/admin/courses');
    const databases = await screen.findByRole('link', { name: /Databases/ });
    expect(databases).toHaveAttribute('href', '/admin/courses/c1');
    expect(within(databases).getByText('CS-201')).toBeInTheDocument();
    expect(within(databases).getByText('Active')).toBeInTheDocument();
    expect(within(databases).getByText('2030/2031')).toBeInTheDocument();
    expect(within(databases).getByText('Fall')).toBeInTheDocument();
    expect(within(databases).getByText('2 instructors · 30 students')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Networks/ })).getByText('Archived')).toBeInTheDocument();
    expect(urls(fetchMock)[0]).toBe('/api/admin/subjects?page=1&pageSize=20');
    const nav = screen.getByRole('navigation', { name: en['nav.main'] });
    expect(within(nav).getByRole('link', { name: en['nav.courses'] })).toHaveAttribute('aria-current', 'page');
  });

  it('shows a loading state, then an empty state', async () => {
    mockApi({ [SUBJECTS]: [() => page([])] });
    renderApp('/admin/courses');
    expect(screen.getByText(en['courses.loading'])).toBeInTheDocument();
    expect(await screen.findByText(en['courses.emptyNone'])).toBeInTheDocument();
  });

  it('searches and filters through the backend, and returns to page 1', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SUBJECTS]: [() => page([summary()])] });
    renderApp('/admin/courses?page=3');
    await screen.findByRole('link', { name: /Databases/ });
    expect(urls(fetchMock)[0]).toBe('/api/admin/subjects?page=3&pageSize=20');

    await user.type(screen.getByRole('textbox', { name: en['courses.searchLabel'] }), '  CS-2 ');
    await user.click(screen.getByRole('button', { name: en['courses.searchButton'] }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/admin/subjects?search=CS-2&page=1&pageSize=20'));

    await user.click(within(screen.getByRole('group', { name: en['courses.statusLabel'] })).getByRole('button', { name: 'Archived' }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/admin/subjects?search=CS-2&status=Archived&page=1&pageSize=20'));
  });

  it('says when nothing matches the search, and pages with the real totals', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SUBJECTS]: [() => page([summary()], { page: 1, totalCount: 45 }), () => page([summary({ id: 'c9', name: 'Page Two' })], { page: 2, totalCount: 45 })] });
    renderApp('/admin/courses');
    expect(await screen.findByText('1–20 of 45')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('link', { name: /Page Two/ })).toBeInTheDocument();
    expect(urls(fetchMock).at(-1)).toBe('/api/admin/subjects?page=2&pageSize=20');
  });

  it('shows a filtered empty message', async () => {
    mockApi({ [SUBJECTS]: [() => page([])] });
    renderApp('/admin/courses?q=zzz');
    expect(await screen.findByText(en['courses.emptyFiltered'])).toBeInTheDocument();
  });

  it('an error is shown as an error with a retry, never as an empty list', async () => {
    const user = userEvent.setup();
    mockApi({ [SUBJECTS]: [() => problem(500, undefined, 'boom'), () => page([summary()])] });
    renderApp('/admin/courses');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.queryByText(en['courses.emptyNone'])).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByRole('link', { name: /Databases/ })).toBeInTheDocument();
  });

  it('in Arabic: right to left, with Arabic labels', async () => {
    chooseLanguage('ar');
    mockApi({ [SUBJECTS]: [() => page([summary({ status: 'Archived' })])] });
    renderApp('/admin/courses');
    const card = await screen.findByRole('link', { name: /Databases/ });
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(within(card).getByText(ar['courses.status.Archived'])).toBeInTheDocument();
    expect(within(card).getByText('2 مدرّس · 30 طالب')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: ar['courses.new'] })).toBeInTheDocument();
  });
});

describe('creating a course', () => {
  it('checks the name before sending, then sends every field as the backend expects and refreshes the list', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SUBJECTS]: [() => page([]), () => page([summary()])], 'POST /api/admin/subjects': [() => jsonResponse(201, detail())] });
    renderApp('/admin/courses');
    await user.click(await screen.findByRole('button', { name: en['courses.new'] }));
    await user.click(screen.getByRole('button', { name: en['courses.create'] }));
    expect(screen.getByText(en['courses.val.nameRequired'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/subjects')).toHaveLength(0);

    await user.type(screen.getByLabelText(en['courses.name']), '  Databases ');
    await user.type(screen.getByLabelText(en['courses.code']), 'CS-201');
    await user.type(screen.getByLabelText(en['courses.year']), '2030/2031');
    await user.type(screen.getByLabelText(en['courses.semester']), 'Fall');
    await user.type(screen.getByLabelText(en['courses.description']), 'Relational design');
    await user.click(screen.getByRole('button', { name: en['courses.create'] }));

    expect(await screen.findByText(en['courses.created'])).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /api/admin/subjects')[0])).toEqual({
      name: 'Databases',
      code: 'CS-201',
      description: 'Relational design',
      academicYear: '2030/2031',
      semester: 'Fall',
    });
    expect(await screen.findByRole('link', { name: /Databases/ })).toBeInTheDocument();
  });

  it('refuses a name or code that is too long before sending', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SUBJECTS]: [() => page([])] });
    renderApp('/admin/courses');
    await user.click(await screen.findByRole('button', { name: en['courses.new'] }));
    await user.click(screen.getByLabelText(en['courses.name']));
    await user.paste('x'.repeat(151));
    await user.click(screen.getByLabelText(en['courses.code']));
    await user.paste('y'.repeat(31));
    await user.click(screen.getByRole('button', { name: en['courses.create'] }));
    expect(screen.getAllByText('This must be at most 150 characters.')).toHaveLength(1);
    expect(screen.getByText('This must be at most 30 characters.')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/subjects')).toHaveLength(0);
  });

  it('shows the duplicate-course refusal and keeps what was typed', async () => {
    const user = userEvent.setup();
    mockApi({ [SUBJECTS]: [() => page([])], 'POST /api/admin/subjects': [() => problem(409, 'duplicate_subject', 'A subject with this name or code already exists.')] });
    renderApp('/admin/courses');
    await user.click(await screen.findByRole('button', { name: en['courses.new'] }));
    await user.type(screen.getByLabelText(en['courses.name']), 'Databases');
    await user.click(screen.getByRole('button', { name: en['courses.create'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['srv.duplicateSubject']);
    expect(screen.getByLabelText(en['courses.name'])).toHaveValue('Databases');
  });

  it('shows the backend field errors on the fields', async () => {
    const user = userEvent.setup();
    mockApi({
      [SUBJECTS]: [() => page([])],
      'POST /api/admin/subjects': [() => problem(400, 'validation_failed', 'One or more fields are invalid.', { name: ['Name must not contain control characters.'] })],
    });
    renderApp('/admin/courses');
    await user.click(await screen.findByRole('button', { name: en['courses.new'] }));
    await user.type(screen.getByLabelText(en['courses.name']), 'Databases');
    await user.click(screen.getByRole('button', { name: en['courses.create'] }));
    expect(await screen.findByText('Name must not contain control characters.')).toBeInTheDocument();
  });
});

describe('one course', () => {
  const open = (extra: Record<string, Array<() => Response>> = {}, subject: SubjectDetail = detail()) =>
    mockApi({ [SUBJECT]: [() => jsonResponse(200, subject)], ...extra });

  it('shows the details, the responsible instructor and both member lists', async () => {
    open();
    renderApp('/admin/courses/c1');
    expect(await screen.findByRole('heading', { name: 'Databases' })).toBeInTheDocument();
    expect(screen.getByText('Relational design')).toBeInTheDocument();
    expect(screen.getByText('CS-201')).toBeInTheDocument();
    const instructors = screen.getByRole('region', { name: /^Instructors/ });
    expect(within(instructors).getByText('Sara Ali')).toBeInTheDocument();
    expect(within(instructors).getByText(en['courses.responsible'], { selector: '.badge' })).toBeInTheDocument();
    expect(within(instructors).getByText('Omar K')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /^Students/ })).getByText('Lina M')).toBeInTheDocument();
  });

  it('an unknown course is a clear error with a way back', async () => {
    mockApi({ [SUBJECT]: [() => problem(404, 'subject_not_found', 'The subject was not found.')] });
    renderApp('/admin/courses/c1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.notFound']);
    expect(screen.getByRole('link', { name: en['courses.back'] })).toHaveAttribute('href', '/admin/courses');
  });

  it('edits the course: the form holds the stored values and the whole request is sent', async () => {
    const user = userEvent.setup();
    const fetchMock = open({ 'PUT /api/admin/subjects/c1': [() => jsonResponse(200, detail({ name: 'Advanced Databases', semester: null }))] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.edit'] }));
    expect(screen.getByLabelText(en['courses.name'])).toHaveValue('Databases');
    expect(screen.getByLabelText(en['courses.year'])).toHaveValue('2030/2031');
    await user.clear(screen.getByLabelText(en['courses.name']));
    await user.type(screen.getByLabelText(en['courses.name']), 'Advanced Databases');
    await user.clear(screen.getByLabelText(en['courses.semester'])); // an empty string clears it on the backend
    await user.click(screen.getByRole('button', { name: en['courses.saveChanges'] }));
    expect(await screen.findByText(en['courses.updated'])).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/admin/subjects/c1')[0])).toEqual({
      name: 'Advanced Databases',
      code: 'CS-201',
      description: 'Relational design',
      academicYear: '2030/2031',
      semester: '',
    });
    expect(screen.getByRole('heading', { name: 'Advanced Databases' })).toBeInTheDocument();
  });

  it('archives only after confirmation, then offers to restore', async () => {
    const user = userEvent.setup();
    const fetchMock = open({ 'POST /api/admin/subjects/c1/archive': [() => jsonResponse(200, detail({ status: 'Archived', archivedAt: '2030-02-01T09:00:00+00:00' }))] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.archive'] }));
    expect(callsTo(fetchMock, 'POST /api/admin/subjects/c1/archive')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.archive'] }));
    expect(await screen.findByText(en['courses.archived'])).toBeInTheDocument();
    expect(screen.getByText(en['courses.archivedNote'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en['courses.restore'] })).toBeInTheDocument();
    // An archived course takes no new members.
    expect(screen.queryByLabelText(en['members.findStudent'])).not.toBeInTheDocument();
    expect(screen.getAllByText(en['members.archivedCannotAdd'])).toHaveLength(2);
  });

  it('restores without a dialog and shows the course active again', async () => {
    const user = userEvent.setup();
    const fetchMock = open({ 'POST /api/admin/subjects/c1/restore': [() => jsonResponse(200, detail())] }, detail({ status: 'Archived' }));
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.restore'] }));
    expect(await screen.findByText(en['courses.restored'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/subjects/c1/restore')).toHaveLength(1);
    expect(screen.getByRole('button', { name: en['courses.archive'] })).toBeInTheDocument();
  });

  it('shows the server refusal when the status already changed, and reloads', async () => {
    const user = userEvent.setup();
    open({ 'POST /api/admin/subjects/c1/archive': [() => problem(409, 'subject_status_unchanged', 'The subject is already archived.')] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.archive'] }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.archive'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['srv.subjectAlreadyArchived']);
  });

  it('deletes after confirmation and returns to the list', async () => {
    const user = userEvent.setup();
    const fetchMock = open({ 'DELETE /api/admin/subjects/c1': [() => new Response(null, { status: 204 })], [SUBJECTS]: [() => page([])] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.delete'] }));
    expect(callsTo(fetchMock, 'DELETE /api/admin/subjects/c1')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.delete'] }));
    expect(await screen.findByText(en['courses.emptyNone'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /api/admin/subjects/c1')).toHaveLength(1);
  });

  it('a course with exams cannot be deleted: the refusal is shown and the course stays', async () => {
    const user = userEvent.setup();
    open({ 'DELETE /api/admin/subjects/c1': [() => problem(409, 'subject_in_use', 'The subject has exams and cannot be deleted.')] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: en['courses.delete'] }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.delete'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['srv.subjectInUse']);
    expect(screen.getByRole('heading', { name: 'Databases' })).toBeInTheDocument();
  });

  it('adds a student found through the accounts list, sending only the chosen id', async () => {
    const user = userEvent.setup();
    const fetchMock = open({
      [ACCOUNTS]: [() => page([account(lina, 'Student'), account({ id: 'p-new', fullName: 'Noor T', email: 'noor@example.test' }, 'Student')])],
      'POST /api/admin/subjects/c1/students': [() => jsonResponse(200, { added: 1, alreadyAssigned: 0 })],
      [SUBJECT]: [() => jsonResponse(200, detail()), () => jsonResponse(200, detail({ students: [lina, { id: 'p-new', fullName: 'Noor T', email: 'noor@example.test' }] }))],
    });
    renderApp('/admin/courses/c1');
    const students = await screen.findByRole('region', { name: /^Students/ });
    await user.type(within(students).getByLabelText(en['members.findStudent']), 'noor');
    await user.click(within(students).getByRole('button', { name: en['members.search'] }));
    expect(urls(fetchMock).find((url) => url.startsWith('/api/admin/accounts'))).toBe('/api/admin/accounts?role=Student&search=noor&pageSize=10');
    // Lina is already a member, so only Noor is offered.
    expect(within(students).queryByRole('button', { name: 'Add Lina M' })).not.toBeInTheDocument();
    await user.click(await within(students).findByRole('button', { name: 'Add Noor T' }));
    expect(await within(students).findByText('1 added, 0 already assigned.')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /api/admin/subjects/c1/students')[0])).toEqual({ userIds: ['p-new'] });
    expect(within(students).getByText('Noor T', { selector: 'bdi' })).toBeInTheDocument();
  });

  it('says so when no account matches', async () => {
    const user = userEvent.setup();
    open({ [ACCOUNTS]: [() => page([account(lina, 'Student')])] });
    renderApp('/admin/courses/c1');
    const students = await screen.findByRole('region', { name: /^Students/ });
    await user.click(within(students).getByRole('button', { name: en['members.search'] }));
    expect(await within(students).findByText(en['members.noResults'])).toBeInTheDocument();
  });

  it('adds an instructor, and shows the backend refusal for an invalid id', async () => {
    const user = userEvent.setup();
    const fetchMock = open({
      [ACCOUNTS]: [() => page([account({ id: 'p-bad', fullName: 'Bad Id', email: 'bad@example.test' }, 'Instructor')])],
      'POST /api/admin/subjects/c1/instructors': [() => problem(400, 'validation_failed', 'One or more fields are invalid.', { userIds: ['Every id must belong to an existing instructor account.'] })],
    });
    renderApp('/admin/courses/c1');
    const instructors = await screen.findByRole('region', { name: /^Instructors/ });
    await user.click(within(instructors).getByRole('button', { name: en['members.search'] }));
    await user.click(await within(instructors).findByRole('button', { name: 'Add Bad Id' }));
    expect(await within(instructors).findByRole('alert')).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/subjects/c1/instructors')).toHaveLength(1);
  });

  it('removes a student only after confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = open({
      'DELETE /api/admin/subjects/c1/students/p-lina': [() => new Response(null, { status: 204 })],
      [SUBJECT]: [() => jsonResponse(200, detail()), () => jsonResponse(200, detail({ students: [] }))],
    });
    renderApp('/admin/courses/c1');
    const students = await screen.findByRole('region', { name: /^Students/ });
    await user.click(within(students).getByRole('button', { name: 'Remove Lina M' }));
    expect(callsTo(fetchMock, 'DELETE /api/admin/subjects/c1/students/p-lina')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['members.remove'] }));
    expect(await screen.findByText(en['members.removed'])).toBeInTheDocument();
    expect(await within(screen.getByRole('region', { name: /^Students/ })).findByText(en['members.empty'])).toBeInTheDocument();
  });

  it('the responsible instructor cannot be removed until another is assigned: the server refusal is shown', async () => {
    const user = userEvent.setup();
    open({ 'DELETE /api/admin/subjects/c1/instructors/p-sara': [() => problem(409, 'responsible_instructor_required', 'This instructor is responsible for the course. Assign another responsible instructor before removing them.')] });
    renderApp('/admin/courses/c1');
    const instructors = await screen.findByRole('region', { name: /^Instructors/ });
    await user.click(within(instructors).getByRole('button', { name: 'Remove Sara Ali' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['members.remove'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['srv.responsibleRequired']);
  });

  it('makes another instructor responsible, with the option to keep the former one as a co-instructor', async () => {
    const user = userEvent.setup();
    const fetchMock = open({
      'PUT /api/admin/subjects/c1/responsible-instructor': [() => jsonResponse(200, detail({ responsibleInstructor: omar }))],
    });
    renderApp('/admin/courses/c1');
    const instructors = await screen.findByRole('region', { name: /^Instructors/ });
    expect(within(instructors).queryByRole('button', { name: 'Make responsible Sara Ali' })).not.toBeInTheDocument();
    await user.click(within(instructors).getByRole('button', { name: 'Make responsible Omar K' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Keep Sara Ali as a co-instructor' }));
    await user.click(within(dialog).getByRole('button', { name: en['courses.makeResponsible'] }));
    expect(await screen.findByText(en['courses.responsibleSet'])).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/admin/subjects/c1/responsible-instructor')[0])).toEqual({ instructorId: 'p-omar', keepFormerAsCoInstructor: true });
    expect(within(screen.getByRole('region', { name: /^Instructors/ })).queryByRole('button', { name: 'Make responsible Omar K' })).not.toBeInTheDocument();
  });

  it('keeps the former instructor off by default', async () => {
    const user = userEvent.setup();
    const fetchMock = open({ 'PUT /api/admin/subjects/c1/responsible-instructor': [() => jsonResponse(200, detail({ responsibleInstructor: omar }))] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: 'Make responsible Omar K' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.makeResponsible'] }));
    await screen.findByText(en['courses.responsibleSet']);
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/admin/subjects/c1/responsible-instructor')[0]).keepFormerAsCoInstructor).toBe(false);
  });

  it('in Arabic the dialogs and the server refusals are in Arabic', async () => {
    chooseLanguage('ar');
    const user = userEvent.setup();
    open({ 'POST /api/admin/subjects/c1/archive': [() => problem(409, 'subject_status_unchanged', 'The subject is already archived.')] });
    renderApp('/admin/courses/c1');
    await user.click(await screen.findByRole('button', { name: ar['courses.archive'] }));
    expect(screen.getByRole('dialog', { name: ar['courses.archiveTitle'] })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: ar['courses.archive'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(ar['srv.subjectAlreadyArchived']);
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});

describe('groups', () => {
  const GROUPS = 'GET /api/admin/groups';

  it('lists the groups with their course and member counts, searching through the backend', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [GROUPS]: [() => page([group(), group({ id: 'g2', name: 'Group B', subjectId: null, subjectName: null })])], [SUBJECTS]: [() => page([summary()])] });
    renderApp('/admin/courses?tab=groups');
    const a = await screen.findByRole('link', { name: /Group A/ });
    expect(a).toHaveAttribute('href', '/admin/groups/g1');
    expect(within(a).getByText('Databases')).toBeInTheDocument();
    expect(within(a).getByText('1 instructors · 12 students')).toBeInTheDocument();
    expect(urls(fetchMock).find((url) => url.startsWith('/api/admin/groups'))).toBe('/api/admin/groups?page=1&pageSize=20');
    await user.type(screen.getByRole('textbox', { name: en['courses.searchLabel'] }), 'B');
    await user.click(screen.getByRole('button', { name: en['courses.searchButton'] }));
    await waitFor(() => expect(urls(fetchMock).filter((url) => url.startsWith('/api/admin/groups')).at(-1)).toBe('/api/admin/groups?search=B&page=1&pageSize=20'));
  });

  it('empty and error states', async () => {
    const user = userEvent.setup();
    mockApi({ [GROUPS]: [() => problem(500, undefined, 'boom'), () => page([])], [SUBJECTS]: [() => page([])] });
    renderApp('/admin/courses?tab=groups');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText(en['groups.emptyNone'])).toBeInTheDocument();
  });

  it('creates a group tied to a course', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [GROUPS]: [() => page([]), () => page([group()])],
      [SUBJECTS]: [() => page([summary(), summary({ id: 'c2', name: 'Networks', status: 'Archived' })])],
      'POST /api/admin/groups': [() => jsonResponse(201, groupDetail())],
    });
    renderApp('/admin/courses?tab=groups');
    const button = await screen.findByRole('button', { name: en['groups.new'] });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await user.click(screen.getByRole('button', { name: en['groups.create'] }));
    expect(screen.getByText(en['groups.val.nameRequired'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'POST /api/admin/groups')).toHaveLength(0);
    await user.type(screen.getByLabelText(en['groups.name']), ' Group A ');
    await user.selectOptions(screen.getByLabelText(en['groups.subject']), 'c1');
    expect(screen.getByRole('option', { name: 'Networks (Archived)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en['groups.create'] }));
    expect(await screen.findByText(en['groups.created'])).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /api/admin/groups')[0])).toEqual({ name: 'Group A', subjectId: 'c1' });
    expect(await screen.findByRole('link', { name: /Group A/ })).toBeInTheDocument();
  });

  it('a group can be created without a course (subjectId null)', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [GROUPS]: [() => page([])], [SUBJECTS]: [() => page([summary()])], 'POST /api/admin/groups': [() => jsonResponse(201, groupDetail({ subjectId: null, subjectName: null }))] });
    renderApp('/admin/courses?tab=groups');
    const button = await screen.findByRole('button', { name: en['groups.new'] });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await user.type(screen.getByLabelText(en['groups.name']), 'Loose group');
    await user.click(screen.getByRole('button', { name: en['groups.create'] }));
    await screen.findByText(en['groups.created']);
    expect(bodyOf(callsTo(fetchMock, 'POST /api/admin/groups')[0])).toEqual({ name: 'Loose group', subjectId: null });
  });

  const openGroup = (extra: Record<string, Array<() => Response>> = {}) =>
    mockApi({ 'GET /api/admin/groups/g1': [() => jsonResponse(200, groupDetail())], [SUBJECTS]: [() => page([summary()])], ...extra });

  it('shows the group, its course link and members; edits it', async () => {
    const user = userEvent.setup();
    const fetchMock = openGroup({ 'PUT /api/admin/groups/g1': [() => jsonResponse(200, groupDetail({ name: 'Group Z' }))] });
    renderApp('/admin/groups/g1');
    expect(await screen.findByRole('heading', { name: 'Group A' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Databases' })).toHaveAttribute('href', '/admin/courses/c1');
    expect(within(screen.getByRole('region', { name: /^Students/ })).getByText('Lina M')).toBeInTheDocument();
    const edit = screen.getByRole('button', { name: en['courses.edit'] });
    await waitFor(() => expect(edit).toBeEnabled());
    await user.click(edit);
    await user.clear(screen.getByLabelText(en['groups.name']));
    await user.type(screen.getByLabelText(en['groups.name']), 'Group Z');
    await user.click(screen.getByRole('button', { name: en['courses.saveChanges'] }));
    expect(await screen.findByText(en['groups.updated'])).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'PUT /api/admin/groups/g1')[0])).toEqual({ name: 'Group Z', subjectId: 'c1' });
    expect(screen.getByRole('heading', { name: 'Group Z' })).toBeInTheDocument();
  });

  it('adds and removes group students; the add goes through the groups endpoints', async () => {
    const user = userEvent.setup();
    const fetchMock = openGroup({
      [ACCOUNTS]: [() => page([account({ id: 'p-new', fullName: 'Noor T', email: 'noor@example.test' }, 'Student')])],
      'POST /api/admin/groups/g1/students': [() => jsonResponse(200, { added: 1, alreadyAssigned: 0 })],
      'DELETE /api/admin/groups/g1/students/p-lina': [() => new Response(null, { status: 204 })],
      'GET /api/admin/groups/g1': [() => jsonResponse(200, groupDetail()), () => jsonResponse(200, groupDetail({ students: [lina, { id: 'p-new', fullName: 'Noor T', email: 'noor@example.test' }] })), () => jsonResponse(200, groupDetail({ students: [] }))],
    });
    renderApp('/admin/groups/g1');
    const students = await screen.findByRole('region', { name: /^Students/ });
    await user.click(within(students).getByRole('button', { name: en['members.search'] }));
    await user.click(await within(students).findByRole('button', { name: 'Add Noor T' }));
    expect(await within(students).findByText('1 added, 0 already assigned.')).toBeInTheDocument();
    expect(bodyOf(callsTo(fetchMock, 'POST /api/admin/groups/g1/students')[0])).toEqual({ userIds: ['p-new'] });

    await user.click(within(screen.getByRole('region', { name: /^Students/ })).getByRole('button', { name: 'Remove Lina M' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['members.remove'] }));
    expect(await screen.findByText(en['members.removed'])).toBeInTheDocument();
    expect(callsTo(fetchMock, 'DELETE /api/admin/groups/g1/students/p-lina')).toHaveLength(1);
  });

  it('deletes the group after confirmation and returns to the groups tab', async () => {
    const user = userEvent.setup();
    const fetchMock = openGroup({ 'DELETE /api/admin/groups/g1': [() => new Response(null, { status: 204 })], 'GET /api/admin/groups': [() => page([])] });
    renderApp('/admin/groups/g1');
    await user.click(await screen.findByRole('button', { name: en['courses.delete'] }));
    expect(callsTo(fetchMock, 'DELETE /api/admin/groups/g1')).toHaveLength(0);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: en['courses.delete'] }));
    expect(await screen.findByText(en['groups.emptyNone'])).toBeInTheDocument();
  });

  it('an unknown group is a clear error', async () => {
    mockApi({ 'GET /api/admin/groups/g1': [() => problem(404, 'group_not_found', 'The group was not found.')], [SUBJECTS]: [() => page([])] });
    renderApp('/admin/groups/g1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.notFound']);
  });
});

describe('who can open it', () => {
  it.each(['Instructor', 'Student'] as const)('a %s is refused and nothing is requested', async (role) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role }));
    const fetchMock = mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByText(en['access.adminTitle'])).toBeInTheDocument();
    expect(callsTo(fetchMock, SUBJECTS)).toHaveLength(0);
  });

  it.each(['/admin/courses/c1', '/admin/groups/g1'])('%s is also Admin only', async (path) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role: 'Instructor' }));
    const fetchMock = mockApi({});
    renderApp(path);
    expect(await screen.findByText(en['access.adminTitle'])).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a signed-out visitor is sent to sign-in', async () => {
    tokenStore.clear();
    mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByRole('heading', { name: en['login.title'] })).toBeInTheDocument();
  });
});
