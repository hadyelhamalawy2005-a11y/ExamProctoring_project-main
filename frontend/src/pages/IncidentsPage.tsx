import { useState } from 'react';
import { describeError } from '../api/errors';
import { decideIncident, listIncidents } from '../api/proctoring';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Chip } from '../components/Chip';
import { Pagination } from '../components/Pagination';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';
import type { TranslationKey } from '../i18n/en';
import type { IncidentDecision } from '../types/api';

const PAGE_SIZE = 20;

// The server sends the decision as Pending, Dismissed or Confirmed; the label is translated, the value is not.
const DECISION_LABEL: Record<IncidentDecision, TranslationKey> = {
  Pending: 'incidents.pending',
  Confirmed: 'incidents.confirmed',
  Dismissed: 'incidents.dismissed',
};

// GET /api/incidents and PUT /api/incidents/{id}/decision. A dismissed event no longer counts in the integrity score;
// the warning count does not go back. The score is advisory and never changes a grade.
export function IncidentsPage() {
  const i18n = useI18n();
  const { t, formatDateTime } = i18n;
  const [decision, setDecision] = useState<IncidentDecision | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const list = useLoader((signal) => listIncidents({ decision, page, pageSize: PAGE_SIZE }, signal), [decision, page]);

  const decide = async (id: string, next: 'Confirmed' | 'Dismissed') => {
    setBusy(id);
    setError(null);
    try {
      await decideIncident(id, next, notes[id]?.trim() ? notes[id].trim() : undefined);
      list.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(null);
    }
  };

  const options: Array<{ value: IncidentDecision | undefined; label: string }> = [
    { value: undefined, label: t('incidents.all') },
    { value: 'Pending', label: t('incidents.pending') },
    { value: 'Confirmed', label: t('incidents.confirmed') },
    { value: 'Dismissed', label: t('incidents.dismissed') },
  ];

  return (
    <div className="page">
      <div className="chips" role="group" aria-label={t('incidents.decision')}>
        {options.map((option) => (
          <Chip
            key={option.value ?? 'all'}
            selected={decision === option.value}
            onClick={() => {
              setDecision(option.value);
              setPage(1);
            }}
          >
            {option.label}
          </Chip>
        ))}
      </div>

      {list.loading && !list.data && <PageLoader label={t('incidents.loading')} />}
      {list.error != null && <Alert tone="error">{describeError(list.error, i18n)}</Alert>}
      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}
      <p className="muted">{t('incidents.advisory')}</p>

      {list.data && list.data.items.length === 0 && <EmptyState title={t('incidents.empty')} icon="flag" />}

      {list.data && list.data.items.length > 0 && (
        <>
          <div className="card-list">
            {list.data.items.map((incident) => (
              <section key={incident.id} className="card">
                <div className="section-header">
                  <h3 dir="ltr">{incident.type}</h3>
                  <span className="muted">{formatDateTime(incident.occurredAt ?? incident.receivedAt)}</span>
                </div>
                <p className="muted">
                  {t('incidents.student')}: <bdi>{incident.studentName}</bdi> · {t('incidents.source')}: {incident.source} ·{' '}
                  {t('incidents.decision')}: {t(DECISION_LABEL[incident.decision])}
                </p>
                {incident.details && (
                  <p className="muted" dir="auto">
                    <bdi>{incident.details}</bdi>
                  </p>
                )}
                {incident.decision === 'Pending' && (
                  <div className="button-row">
                    <input
                      type="text"
                      placeholder={t('incidents.note')}
                      value={notes[incident.id] ?? ''}
                      onChange={(event) => setNotes((previous) => ({ ...previous, [incident.id]: event.target.value }))}
                    />
                    <button type="button" className="button" disabled={busy !== null} onClick={() => void decide(incident.id, 'Confirmed')}>
                      {t('incidents.confirm')}
                    </button>
                    <button type="button" className="button button-secondary" disabled={busy !== null} onClick={() => void decide(incident.id, 'Dismissed')}>
                      {t('incidents.dismiss')}
                    </button>
                  </div>
                )}
              </section>
            ))}
          </div>
          <Pagination
            page={list.data.page}
            pageSize={list.data.pageSize}
            totalCount={list.data.totalCount}
            onPageChange={setPage}
            label={t('incidents.title')}
            noneText={t('incidents.empty')}
          />
        </>
      )}
    </div>
  );
}
