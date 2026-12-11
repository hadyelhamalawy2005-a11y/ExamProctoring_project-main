import { useState, type FormEvent, type ReactNode } from 'react';
import { listAccounts } from '../api/admin';
import { describeError } from '../api/errors';
import { useI18n } from '../i18n/LanguageContext';
import type { ManagedRole, MembersResult, Person } from '../types/api';
import { Alert } from './Feedback';

interface MembersManagerProps {
  idPrefix: string;
  role: ManagedRole;
  heading: string;
  members: Person[];
  canAdd: boolean; // false for an archived course
  busy?: boolean;
  badge?(person: Person): ReactNode;
  extraAction?(person: Person): ReactNode;
  onAdd(userIds: string[]): Promise<MembersResult>;
  onRemove(person: Person): void;
}

// A member list with a search for accounts to add. The candidates come from GET /api/admin/accounts?role=&search= (the
// accounts list), never from a made-up endpoint; the backend still checks that every id is an account of the right role.
export function MembersManager({ idPrefix, role, heading, members, canAdd, busy, badge, extraAction, onAdd, onRemove }: MembersManagerProps) {
  const i18n = useI18n();
  const { t, formatNumber } = i18n;
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Person[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const memberIds = new Set(members.map((member) => member.id));

  const search = async (event: FormEvent) => {
    event.preventDefault();
    setSearching(true);
    setFailure(null);
    setNotice(null);
    try {
      const page = await listAccounts({ role, search: term.trim() || undefined, pageSize: 10 });
      setResults(page.items.map((account) => ({ id: account.id, fullName: account.fullName, email: account.email })));
    } catch (error) {
      setFailure(error);
    } finally {
      setSearching(false);
    }
  };

  const add = async (person: Person) => {
    setAdding(person.id);
    setFailure(null);
    setNotice(null);
    try {
      const result = await onAdd([person.id]);
      setNotice(t('members.added', { added: formatNumber(result.added), already: formatNumber(result.alreadyAssigned) }));
    } catch (error) {
      setFailure(error);
    } finally {
      setAdding(null);
    }
  };

  const candidates = (results ?? []).filter((person) => !memberIds.has(person.id));
  const inputId = `${idPrefix}-search`;

  return (
    <section className="card members" aria-labelledby={`${idPrefix}-heading`}>
      <h2 id={`${idPrefix}-heading`}>
        {heading} <span className="muted">({formatNumber(members.length)})</span>
      </h2>

      {members.length === 0 ? (
        <p className="muted">{t('members.empty')}</p>
      ) : (
        <ul className="member-list">
          {members.map((person) => (
            <li key={person.id} className="member-row">
              <span className="member-info">
                <bdi>{person.fullName}</bdi>
                <span dir="ltr" className="item-email">
                  {person.email}
                </span>
                {badge?.(person)}
              </span>
              <span className="button-row">
                {extraAction?.(person)}
                <button
                  type="button"
                  className="button button-danger-outline button-small"
                  disabled={busy}
                  aria-label={`${t('members.remove')} ${person.fullName}`}
                  onClick={() => onRemove(person)}
                >
                  {t('members.remove')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {failure != null && <Alert tone="error">{describeError(failure, i18n)}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {canAdd ? (
        <form className="member-search" onSubmit={(event) => void search(event)}>
          <label htmlFor={inputId}>{role === 'Instructor' ? t('members.findInstructor') : t('members.findStudent')}</label>
          <div className="search-row">
            <input id={inputId} value={term} onChange={(event) => setTerm(event.target.value)} placeholder={t('members.searchHint')} maxLength={200} />
            <button type="submit" className="button button-secondary" disabled={searching}>
              {searching ? t('common.loading') : t('members.search')}
            </button>
          </div>
          {results && candidates.length === 0 && <p className="muted">{t('members.noResults')}</p>}
          {candidates.length > 0 && (
            <ul className="member-list" aria-label={t('members.search')}>
              {candidates.map((person) => (
                <li key={person.id} className="member-row">
                  <span className="member-info">
                    <bdi>{person.fullName}</bdi>
                    <span dir="ltr" className="item-email">
                      {person.email}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="button button-small"
                    disabled={busy || adding !== null}
                    aria-label={`${t('members.add')} ${person.fullName}`}
                    onClick={() => void add(person)}
                  >
                    {adding === person.id ? t('common.saving') : t('members.add')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
      ) : (
        <p className="muted">{t('members.archivedCannotAdd')}</p>
      )}
    </section>
  );
}
