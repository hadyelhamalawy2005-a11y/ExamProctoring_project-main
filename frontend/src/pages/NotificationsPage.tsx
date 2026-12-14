import { useState } from 'react';
import { Link } from 'react-router-dom';
import { describeError } from '../api/errors';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notifications';
import { Alert, EmptyState, PageLoader } from '../components/Feedback';
import { Pagination } from '../components/Pagination';
import { useLoader } from '../hooks/useLoader';
import { useI18n } from '../i18n/LanguageContext';

const PAGE_SIZE = 20;

// GET /api/notifications and the read routes, for every role. There is no push channel: this page and the bell poll.
export function NotificationsPage() {
  const i18n = useI18n();
  const { t, formatNumber, formatDateTime } = i18n;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ cause: unknown } | null>(null);
  const list = useLoader((signal) => listNotifications({ unreadOnly, page, pageSize: PAGE_SIZE }, signal), [unreadOnly, page]);

  const read = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      await markNotificationRead(id);
      list.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(null);
    }
  };

  const readAll = async () => {
    setBusy('all');
    setError(null);
    try {
      await markAllNotificationsRead();
      list.reload();
    } catch (caught) {
      setError({ cause: caught });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <div className="section-header">
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(event) => {
              setUnreadOnly(event.target.checked);
              setPage(1);
            }}
          />
          <span>{t('notif.unreadOnly')}</span>
        </label>
        <button type="button" className="button button-secondary" disabled={busy !== null} onClick={() => void readAll()}>
          {t('notif.markAll')}
        </button>
      </div>

      {list.loading && !list.data && <PageLoader label={t('notif.loading')} />}
      {list.error != null && <Alert tone="error">{describeError(list.error, i18n)}</Alert>}
      {error && <Alert tone="error">{describeError(error.cause, i18n)}</Alert>}

      {list.data && list.data.items.length === 0 && <EmptyState title={t('notif.empty')} icon="bell" />}

      {list.data && list.data.items.length > 0 && (
        <>
          <p className="muted">{t('notif.unread', { n: formatNumber(list.data.unreadCount) })}</p>
          <div className="card-list">
            {list.data.items.map((item) => (
              <div key={item.id} className={`card ${item.readAt ? '' : 'is-unread'}`}>
                <div className="section-header">
                  <h3>
                    <bdi>{item.title}</bdi>
                  </h3>
                  <span className="muted">{formatDateTime(item.createdAt)}</span>
                </div>
                <p dir="auto">
                  <bdi>{item.body}</bdi>
                </p>
                <div className="button-row">
                  {!item.readAt && (
                    <button type="button" className="link-button" disabled={busy !== null} onClick={() => void read(item.id)}>
                      {t('notif.markRead')}
                    </button>
                  )}
                  {item.examId && (
                    <Link className="link-button" to="/student/exams">
                      {t('notif.openExam')}
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
          <Pagination
            page={list.data.page}
            pageSize={list.data.pageSize}
            totalCount={list.data.totalCount}
            onPageChange={setPage}
            label={t('notif.title')}
            noneText={t('notif.empty')}
          />
        </>
      )}
    </div>
  );
}
