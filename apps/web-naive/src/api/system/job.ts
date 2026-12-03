import type { JobSaveRequest, JobVO, PageResult, SysJobRunLog } from './types';

import { requestClient } from '#/api/request';

function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

/** 定时任务管理 */
export const jobApi = {
  /** 任务列表（代码注册表 + 表覆盖） */
  list() {
    return get<JobVO[]>('/job/list');
  },
  /** 近期执行日志（1 基分页） */
  runLog(jobKey: string, pageNum = 1, pageSize = 20) {
    return get<PageResult<SysJobRunLog>>('/job/run-log', {
      jobKey,
      pageNum,
      pageSize,
    });
  },
  /** 保存配置（cron/参数/说明）并立即生效 */
  save(data: JobSaveRequest) {
    return requestClient.post<JobVO>('/job/save', data);
  },
  enable(jobKey: string) {
    return requestClient.post<JobVO>('/job/enable', { jobKey });
  },
  disable(jobKey: string) {
    return requestClient.post<JobVO>('/job/disable', { jobKey });
  },
  /** 立即触发一次 */
  trigger(jobKey: string) {
    return requestClient.post<number>('/job/trigger', { jobKey });
  },
};
