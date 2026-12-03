import type {
  Id,
  IdRequest,
  PageResult,
  SysConfig,
  SysMessage,
  SysMessageTemplate,
  SysUserMessage,
} from './types';

import { requestClient } from '#/api/request';

function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

/** 消息模板管理 */
export const messageTemplateApi = {
  list(params?: Record<string, any>) {
    return get<PageResult<SysMessageTemplate>>(
      '/message/template/list',
      params,
    );
  },
  get(id: Id) {
    return get<null | SysMessageTemplate>('/message/template/get', { id });
  },
  save(data: Partial<SysMessageTemplate> & { id?: Id }) {
    return requestClient.post<SysMessageTemplate>(
      '/message/template/save',
      data,
    );
  },
  delete(id: Id) {
    return requestClient.post<null>('/message/template/delete', {
      id,
    } satisfies IdRequest);
  },
};

/** 消息中心：记录、发送、重发、配置 */
export const messageApi = {
  list(params?: Record<string, any>) {
    return get<PageResult<SysMessage>>('/message/list', params);
  },
  /** 手动发送（入队，由 job 驱动） */
  send(data: {
    templateCode: string;
    params?: Record<string, any>;
    recipients: string[];
    channels?: string[];
    bizId?: string;
    configId?: string;
  }) {
    return requestClient.post<number>('/message/send', data);
  },
  retry(id: Id) {
    return requestClient.post<number>('/message/retry', {
      id,
    } satisfies IdRequest);
  },
  /** 手动触发一次发送驱动（验证用） */
  trigger(limit = 100) {
    return requestClient.post<number>('/message/trigger', undefined, {
      params: { limit },
    });
  },
  /** 渠道配置列表（conflux.notify.*，凭证脱敏） */
  configList() {
    return get<SysConfig[]>('/message/config/list');
  },
};

/** 站内信（当前用户） */
export const userMessageApi = {
  list() {
    return get<SysUserMessage[]>('/user-message/list');
  },
  unreadCount() {
    return get<number>('/user-message/unread-count');
  },
  read(id: Id) {
    return requestClient.post<number>('/user-message/read', {
      id,
    } satisfies IdRequest);
  },
  readAll() {
    return requestClient.post<number>('/user-message/read-all');
  },
};
