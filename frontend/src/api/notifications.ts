import type { Notification, NotificationPage } from '../types/api';
import { apiRequest } from './client';

// NotificationsController: the caller's own in-app notifications, every role. There is no push channel; clients poll
// the unread count.

export interface NotificationListParams {
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number; // 1-100, default 20
}

export function listNotifications(params: NotificationListParams = {}, signal?: AbortSignal): Promise<NotificationPage> {
  const query = new URLSearchParams();
  if (params.unreadOnly) query.set('unreadOnly', 'true');
  if (params.page) query.set('page', String(params.page));
  if (params.pageSize) query.set('pageSize', String(params.pageSize));
  const text = query.toString();
  return apiRequest<NotificationPage>(`/api/notifications${text ? `?${text}` : ''}`, { signal });
}

export const getUnreadCount = (signal?: AbortSignal) =>
  apiRequest<{ unreadCount: number }>('/api/notifications/unread-count', { signal });

// 404 notification_not_found, also for another user's notification.
export const markNotificationRead = (id: string) =>
  apiRequest<Notification>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });

export const markAllNotificationsRead = () =>
  apiRequest<{ unreadCount: number }>('/api/notifications/read-all', { method: 'POST' });
