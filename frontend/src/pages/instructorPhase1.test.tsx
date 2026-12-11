import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '../auth/tokenStore';
import { ar } from '../i18n/ar';
import { en } from '../i18n/en';
import { callsTo, chooseLanguage, mockApi, renderApp } from '../test/helpers';
import { instructorDashboard, jsonResponse, problem, tokenResponse } from '../test/fixtures';
import type { DashboardExam, GroupDetail, GroupSummary, Person, SubjectOption } from '../types/api';

// Instructor, phase 1: the dashboard of GET /api/instructor/dashboard, and the read-only views of the instructor's own
// courses (GET /api/subjects), groups (GET /api/groups, /api/groups/{id}) and students (GET /api/subjects/{id}/students,
// GET /api/instructor/students). The backend does the scoping; these tests check what is requested and shown.

const DASHBOARD = 'GET /api/instructor/dashboard';
const SUBJECTS = 'GET /api/subjects';
const GROUPS = 'GET /api/groups';
const MY_STUDENTS = 'GET /api/instructor/students';

const lina: Person = { id: 'p-lina', fullName: 'Lina M', email: 'lina@example.test' };
const noor: Person = { id: 'p-noor', fullName: 'Noor T', email: 'noor@example.test' };
const sara: Person = { id: 'p-sara', fullName: 'Sara Ali', email: 'sara@example.test' };

const subject = (patch: Partial<SubjectOption> = {}): SubjectOption => ({ id: 'c1', name: 'Databases', code: 'CS-201', status: 'Active', isResponsible: true, ...patch });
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
  students: [lina, noor],
  ...patch,
});
const nextExam = (patch: Partial<DashboardExam> = {}): DashboardExam => ({
  id: 'e1',
  title: 'Midterm',
  subjectName: 'Databases',
  startsAt: '2030-03-01T09:00:00+00:00',
  endsAt: '2030-03-01T10:30:00+00:00',
  durationMinutes: 90,
  status: 'Published',
  phase: 'Upcoming',
  ...patch,
});
const page = <T,>(items: T[], extra: Partial<{ page: number; totalCount: number }> = {}) =>
  jsonResponse(200, { items, page: extra.page ?? 1, pageSize: 20, totalCount: extra.totalCount ?? items.length });
const urls = (fetchMock: ReturnType<typeof mockApi>) => fetchMock.mock.calls.map(([url]) => String(url));

beforeEach(() => {
  chooseLanguage('en');
  tokenStore.setFromTokenResponse(tokenResponse({ role: 'Instructor' }));
});
afterEach(() => vi.unstubAllEnvs());

describe('the instructor dashboard', () => {
  const busy = instructorDashboard({
    exams: { draft: 2, published: 5, finished: 4, cancelled: 1, total: 12 },
    examsOpenNow: 1,
    attemptsInProgress: 7,
    attemptsToGrade: 3,
    answersToGrade: 19,
    examsAwaitingRelease: 2,
    examsReadyToRelease: 1,
    pendingIncidents: 4,
    unreadNotifications: 6,
    nextExams: [nextExam(), nextExam({ id: 'e2', title: 'Quiz 2', subjectName: null, phase: 'Open' })],
  });

  it('shows every number the server returns, from one request, and no invented ones', async () => {
    const fetchMock = mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(await screen.findByTestId('count-Draft')).toHaveTextContent('Draft: 2');
    const expected: Record<string, string> = {
      Published: 'Published: 5',
      Finished: 'Finished: 4',
      Cancelled: 'Cancelled: 1',
      examsOpenNow: 'Open now: 1',
      attemptsInProgress: 'Attempts in progress: 7',
      attemptsToGrade: 'Attempts to grade: 3',
      answersToGrade: 'Answers to grade: 19',
      examsAwaitingRelease: 'Awaiting release of results: 2',
      examsReadyToRelease: 'Ready to release: 1',
      pendingIncidents: 'Incidents to review: 4',
      unreadNotifications: 'Unread notifications: 6',
    };
    for (const [key, text] of Object.entries(expected)) expect(screen.getByTestId(`count-${key}`)).toHaveTextContent(text);
    expect(urls(fetchMock)).toEqual(['/api/instructor/dashboard']);
  });

  it('lists the next exams with subject, phase and start, each opening the exam', async () => {
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    const midterm = await screen.findByRole('link', { name: /Midterm/ });
    expect(midterm).toHaveAttribute('href', '/exams/e1');
    expect(within(midterm).getByText('Databases')).toBeInTheDocument();
    expect(within(midterm).getByText(en['phase.Upcoming'])).toBeInTheDocument();
    const quiz = screen.getByRole('link', { name: /Quiz 2/ });
    expect(within(quiz).getByText(en['phase.Open'])).toBeInTheDocument();
  });

  it('says so when there are no published exams ahead (real zeros stay zeros)', async () => {
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, instructorDashboard())] });
    renderApp('/instructor');
    expect(await screen.findByText(en['home.nextExamsEmpty'])).toBeInTheDocument();
    expect(screen.getByTestId('count-Draft')).toHaveTextContent('Draft: 0');
  });

  it('shows a loading state first, and nothing numeric until the server answers', async () => {
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(screen.getByText(en['home.loading'])).toBeInTheDocument();
    expect(screen.queryByTestId('count-Draft')).not.toBeInTheDocument();
    await screen.findByTestId('count-Draft');
  });

  it('an error is an error with a retry, never zeros', async () => {
    const user = userEvent.setup();
    mockApi({ [DASHBOARD]: [() => problem(500, undefined, 'boom'), () => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.queryByTestId('count-Draft')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByTestId('count-Draft')).toHaveTextContent('Draft: 2');
  });

  it('the exam status cards open the exam list for that status; Finished only where the list can filter by it', async () => {
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(await screen.findByTestId('count-Draft')).toHaveAttribute('href', '/exams?status=Draft');
    expect(screen.getByTestId('count-Published')).toHaveAttribute('href', '/exams?status=Published');
    expect(screen.getByTestId('count-Finished')).not.toHaveAttribute('href');
  });

  it('with the Finished filter deployed, the Finished card is a link too', async () => {
    vi.stubEnv('VITE_FINISHED_STATUS', 'true');
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(await screen.findByTestId('count-Finished')).toHaveAttribute('href', '/exams?status=Finished');
  });

  it('in Arabic: right to left, Arabic labels, Western digits', async () => {
    chooseLanguage('ar');
    mockApi({ [DASHBOARD]: [() => jsonResponse(200, busy)] });
    renderApp('/instructor');
    expect(await screen.findByTestId('count-attemptsToGrade')).toHaveTextContent(`${ar['home.attemptsToGrade']}: 3`);
    expect(screen.getByText(ar['home.attention'])).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});

describe('my courses', () => {
  it('lists only what GET /api/subjects returns, with status and the instructor’s role in each course', async () => {
    const fetchMock = mockApi({ [SUBJECTS]: [() => jsonResponse(200, { items: [subject(), subject({ id: 'c2', name: 'Networks', code: null, status: 'Archived', isResponsible: false })] })] });
    renderApp('/courses');
    const databases = await screen.findByRole('link', { name: /Databases/ });
    expect(databases).toHaveAttribute('href', '/courses/c1');
    expect(within(databases).getByText('CS-201')).toBeInTheDocument();
    expect(within(databases).getByText('Active')).toBeInTheDocument();
    expect(within(databases).getByText(en['mycourses.responsible'])).toBeInTheDocument();
    const networks = screen.getByRole('link', { name: /Networks/ });
    expect(within(networks).getByText('Archived')).toBeInTheDocument();
    expect(within(networks).getByText(en['mycourses.coInstructor'])).toBeInTheDocument();
    expect(urls(fetchMock)).toEqual(['/api/subjects']);
  });

  it('offers no admin action: no create, edit, archive, delete or assignment', async () => {
    mockApi({ [SUBJECTS]: [() => jsonResponse(200, { items: [subject()] })] });
    renderApp('/courses');
    await screen.findByRole('link', { name: /Databases/ });
    for (const key of ['courses.new', 'courses.edit', 'courses.archive', 'courses.restore', 'courses.delete', 'groups.new'] as const) {
      expect(screen.queryByRole('button', { name: en[key] })).not.toBeInTheDocument();
    }
    expect(screen.getByText(en['mycourses.readOnly'])).toBeInTheDocument();
  });

  it('is in the instructor navigation', async () => {
    mockApi({ [SUBJECTS]: [() => jsonResponse(200, { items: [] })] });
    renderApp('/courses');
    const nav = await screen.findByRole('navigation', { name: en['nav.main'] });
    expect(within(nav).getByRole('link', { name: en['nav.courses'] })).toHaveAttribute('aria-current', 'page');
  });

  it('empty and error states', async () => {
    const user = userEvent.setup();
    mockApi({ [SUBJECTS]: [() => problem(500, undefined, 'boom'), () => jsonResponse(200, { items: [] })] });
    renderApp('/courses');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    expect(screen.queryByText(en['mycourses.emptyCourses'])).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText(en['mycourses.emptyCourses'])).toBeInTheDocument();
  });

  it('in Arabic, right to left', async () => {
    chooseLanguage('ar');
    mockApi({ [SUBJECTS]: [() => jsonResponse(200, { items: [subject({ status: 'Archived', isResponsible: false })] })] });
    renderApp('/courses');
    const card = await screen.findByRole('link', { name: /Databases/ });
    expect(within(card).getByText(ar['courses.status.Archived'])).toBeInTheDocument();
    expect(within(card).getByText(ar['mycourses.coInstructor'])).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});

describe('a course and its students', () => {
  const STUDENTS = 'GET /api/subjects/c1/students';

  it('shows the course and its students, requested through the instructor endpoint', async () => {
    const fetchMock = mockApi({ [SUBJECTS]: [() => jsonResponse(200, { items: [subject()] })], [STUDENTS]: [() => page([lina, noor], { totalCount: 2 })] });
    renderApp('/courses/c1');
    expect(await screen.findByRole('heading', { name: 'Databases' })).toBeInTheDocument();
    const students = await screen.findByRole('region', { name: /^Students/ });
    expect(await within(students).findByText('Lina M')).toBeInTheDocument();
    expect(within(students).getByText('noor@example.test')).toBeInTheDocument();
    expect(within(students).getByRole('heading', { name: /Students\s*\(2\)/ })).toBeInTheDocument();
    expect(urls(fetchMock)).toContain('/api/subjects/c1/students?page=1&pageSize=20');
    expect(screen.getByText(en['mycourses.responsible'])).toBeInTheDocument();
  });

  it('searches and pages through the backend, and offers nothing that changes membership', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBJECTS]: [() => jsonResponse(200, { items: [subject()] })],
      [STUDENTS]: [() => page([lina], { page: 1, totalCount: 45 }), () => page([noor], { page: 2, totalCount: 45 })],
    });
    renderApp('/courses/c1');
    expect(await screen.findByText('1–20 of 45')).toBeInTheDocument();
    for (const name of [en['members.add'], en['members.remove'], en['courses.makeResponsible']]) {
      expect(screen.queryByRole('button', { name: new RegExp(name) })).not.toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Noor T')).toBeInTheDocument();
    expect(urls(fetchMock).at(-1)).toBe('/api/subjects/c1/students?page=2&pageSize=20');
    await user.type(screen.getByRole('textbox', { name: en['courses.searchLabel'] }), 'noor');
    await user.click(screen.getByRole('button', { name: en['courses.searchButton'] }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/subjects/c1/students?search=noor&page=1&pageSize=20'));
  });

  it('a course that is not in the instructor’s list is "not your course", and its students are never shown', async () => {
    mockApi({
      [SUBJECTS]: [() => jsonResponse(200, { items: [subject({ id: 'other' })] })],
      [STUDENTS]: [() => problem(404, 'subject_not_found', 'The subject was not found.')],
    });
    renderApp('/courses/c1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['mycourses.courseNotFound']);
    expect(screen.queryByText('Lina M')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['courses.back'] })).toHaveAttribute('href', '/courses');
  });

  it('shows the server’s 404 for the students as an error with a retry, and an empty course as empty', async () => {
    const user = userEvent.setup();
    mockApi({
      [SUBJECTS]: [() => jsonResponse(200, { items: [subject()] })],
      [STUDENTS]: [() => problem(500, undefined, 'boom'), () => page([])],
    });
    renderApp('/courses/c1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText(en['members.empty'])).toBeInTheDocument();
  });
});

describe('my groups', () => {
  it('lists the groups with their course and member counts, searching and paging through the backend', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [GROUPS]: [() => page([group(), group({ id: 'g2', name: 'Group B', subjectId: null, subjectName: null })], { totalCount: 45 })],
    });
    renderApp('/courses?tab=groups');
    const a = await screen.findByRole('link', { name: /Group A/ });
    expect(a).toHaveAttribute('href', '/groups/g1');
    expect(within(a).getByText('Databases')).toBeInTheDocument();
    expect(within(a).getByText('1 instructors · 12 students')).toBeInTheDocument();
    expect(urls(fetchMock)[0]).toBe('/api/groups?page=1&pageSize=20');
    expect(screen.getByText('1–20 of 45')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/groups?page=2&pageSize=20'));
    await user.type(screen.getByRole('textbox', { name: en['courses.searchLabel'] }), 'B');
    await user.click(screen.getByRole('button', { name: en['courses.searchButton'] }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/groups?search=B&page=1&pageSize=20'));
  });

  it('empty, filtered-empty and error states, and no group management', async () => {
    const user = userEvent.setup();
    mockApi({ [GROUPS]: [() => problem(500, undefined, 'boom'), () => page([])] });
    renderApp('/courses?tab=groups');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText(en['mycourses.emptyGroups'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en['groups.new'] })).not.toBeInTheDocument();
  });

  it('says when a search matches no group', async () => {
    mockApi({ [GROUPS]: [() => page([])] });
    renderApp('/courses?tab=groups&q=zzz');
    expect(await screen.findByText(en['mycourses.emptyGroupsFiltered'])).toBeInTheDocument();
  });
});

describe('a group', () => {
  it('shows the group, its course name and its members, with nothing to change', async () => {
    mockApi({ 'GET /api/groups/g1': [() => jsonResponse(200, groupDetail())] });
    renderApp('/groups/g1');
    expect(await screen.findByRole('heading', { name: 'Group A' })).toBeInTheDocument();
    expect(screen.getByText('Databases')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /^Instructors/ })).getByText('Sara Ali')).toBeInTheDocument();
    const students = screen.getByRole('region', { name: /^Students/ });
    expect(within(students).getByText('Lina M')).toBeInTheDocument();
    expect(within(students).getByText('Noor T')).toBeInTheDocument();
    for (const key of ['courses.edit', 'courses.delete', 'members.add', 'members.remove'] as const) {
      expect(screen.queryByRole('button', { name: new RegExp(en[key]) })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: en['groups.back'] })).toHaveAttribute('href', '/courses?tab=groups');
  });

  it('a group of another instructor is the server’s 404, shown as not found with a way back, and no student is listed', async () => {
    mockApi({ 'GET /api/groups/g1': [() => problem(404, 'group_not_found', 'The group was not found.')] });
    renderApp('/groups/g1');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.notFound']);
    expect(screen.queryByText('Lina M')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['groups.back'] })).toBeInTheDocument();
  });

  it('a group without a course says so', async () => {
    mockApi({ 'GET /api/groups/g1': [() => jsonResponse(200, groupDetail({ subjectId: null, subjectName: null, students: [] }))] });
    renderApp('/groups/g1');
    expect(await screen.findByText(en['groups.noSubject'])).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: /^Students/ })).getByText(en['members.empty'])).toBeInTheDocument();
  });
});

describe('my students', () => {
  it('lists the students in the instructor’s courses and groups, searching and paging through the backend', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ [MY_STUDENTS]: [() => page([lina, noor], { totalCount: 45 })] });
    renderApp('/courses?tab=students');
    expect(await screen.findByText('Lina M')).toBeInTheDocument();
    expect(screen.getByText('noor@example.test')).toBeInTheDocument();
    expect(screen.getByTestId('students-total')).toHaveTextContent('45 students');
    expect(urls(fetchMock)[0]).toBe('/api/instructor/students?page=1&pageSize=20');
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/instructor/students?page=2&pageSize=20'));
    await user.type(screen.getByRole('textbox', { name: en['courses.searchLabel'] }), 'lina');
    await user.click(screen.getByRole('button', { name: en['courses.searchButton'] }));
    await waitFor(() => expect(urls(fetchMock).at(-1)).toBe('/api/instructor/students?search=lina&page=1&pageSize=20'));
  });

  it('shows no identity data, only name and email', async () => {
    mockApi({ [MY_STUDENTS]: [() => page([lina])] });
    renderApp('/courses?tab=students');
    const row = (await screen.findByText('Lina M')).closest('li') as HTMLElement;
    expect(row).toHaveTextContent('Lina Mlina@example.test');
  });

  it('empty and error states', async () => {
    const user = userEvent.setup();
    mockApi({ [MY_STUDENTS]: [() => problem(500, undefined, 'boom'), () => page([])] });
    renderApp('/courses?tab=students');
    expect(await screen.findByRole('alert')).toHaveTextContent(en['error.server']);
    await user.click(screen.getByRole('button', { name: en['common.tryAgain'] }));
    expect(await screen.findByText(en['mycourses.emptyStudents'])).toBeInTheDocument();
  });

  it('in Arabic, right to left', async () => {
    chooseLanguage('ar');
    mockApi({ [MY_STUDENTS]: [() => page([lina])] });
    renderApp('/courses?tab=students');
    expect(await screen.findByText('Lina M')).toBeInTheDocument();
    expect(screen.getByTestId('students-total')).toHaveTextContent('1 طالب');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});

describe('role protection', () => {
  const paths = ['/courses', '/courses/c1', '/groups/g1'];

  it.each(paths)('an administrator opening %s is refused, and nothing is requested', async (path) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role: 'Admin' }));
    const fetchMock = mockApi({});
    renderApp(path);
    expect(await screen.findByRole('heading', { name: en['access.title'] })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(paths)('a student opening %s is refused, and nothing is requested', async (path) => {
    tokenStore.setFromTokenResponse(tokenResponse({ role: 'Student' }));
    const fetchMock = mockApi({});
    renderApp(path);
    expect(await screen.findByRole('heading', { name: en['access.title'] })).toBeInTheDocument();
    expect(callsTo(fetchMock, SUBJECTS)).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a signed-out visitor is sent to sign-in', async () => {
    tokenStore.clear();
    mockApi({});
    renderApp('/courses');
    expect(await screen.findByRole('heading', { name: en['login.title'] })).toBeInTheDocument();
  });

  it('the admin course pages are still admin only for an instructor', async () => {
    mockApi({});
    renderApp('/admin/courses');
    expect(await screen.findByRole('heading', { name: en['access.adminTitle'] })).toBeInTheDocument();
  });
});
