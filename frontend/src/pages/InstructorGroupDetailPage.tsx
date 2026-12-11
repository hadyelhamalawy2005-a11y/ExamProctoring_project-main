import { Link, useParams } from 'react-router-dom';
import { describeError } from '../api/errors';
import { getMyGroup } from '../api/instructor';
import { Alert, PageLoader } from '../components/Feedback';
import { Icon } from '../components/Icon';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { Person } from '../types/api';

function People({ id, heading, people }: { id: string; heading: string; people: Person[] }) {
  const { t, formatNumber } = useI18n();
  return (
    <section className="card members" aria-labelledby={id}>
      <h2 id={id}>
        {heading} <span className="muted">({formatNumber(people.length)})</span>
      </h2>
      {people.length === 0 ? (
        <p className="muted">{t('members.empty')}</p>
      ) : (
        <ul className="member-list">
          {people.map((person) => (
            <li key={person.id} className="member-row">
              <span className="member-info">
                <bdi>{person.fullName}</bdi>
                <span dir="ltr" className="item-email">
                  {person.email}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// One of the instructor's groups: GET /api/groups/{id}. The server answers 404 for a group the instructor is not assigned to,
// so the member lists are only ever those of an assigned group. The lists come whole (the endpoint does not page them).
export function InstructorGroupDetailPage() {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const { groupId = '' } = useParams();
  const group = useLoader((signal) => getMyGroup(groupId, signal), [groupId]);

  const back = (
    <Link to="/courses?tab=groups" className="back-link">
      <Icon name="arrowBack" size={18} className="icon-flip" />
      {t('groups.back')}
    </Link>
  );

  if (group.loading && !group.data) return <PageLoader label={t('mycourses.loadingGroups')} />;
  if (!group.data) {
    return (
      <div className="page">
        {back}
        <Alert tone="error">
          {describeError(group.error, i18n)}{' '}
          <button type="button" className="link-button" onClick={group.reload}>
            {t('common.tryAgain')}
          </button>
        </Alert>
      </div>
    );
  }

  const data = group.data;
  return (
    <div className="page">
      {back}
      <section className="card" aria-labelledby="group-heading">
        <h1 id="group-heading" dir="auto">
          {data.name}
        </h1>
        <dl className="details-grid">
          <div>
            <dt>{t('groups.subject')}</dt>
            <dd dir="auto">{data.subjectName ? <bdi>{data.subjectName}</bdi> : t('groups.noSubject')}</dd>
          </div>
          <div>
            <dt>{t('courses.createdAt')}</dt>
            <dd>{formatDateTime(data.createdAt)}</dd>
          </div>
        </dl>
      </section>
      <People id="group-instructors-heading" heading={t('courses.instructors')} people={data.instructors} />
      <People id="group-students-heading" heading={t('courses.students')} people={data.students} />
    </div>
  );
}
