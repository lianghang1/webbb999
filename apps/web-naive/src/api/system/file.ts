import type { Id, IdRequest, PageResult } from './types';

import { requestClient } from '#/api/request';

/** GET 统一入口：把业务参数塞进 axios 的 params */
function get<T>(url: string, params?: Record<string, any>) {
  return requestClient.get<T>(url, { params });
}

/** 文件 DTO（对齐后端 FileDTO 实际字段） */
export interface FileDTO {
  contentType?: string;
  fileSize?: number;
  fileType?: string;
  filename?: string;
  id: Id;
  md5?: string;
  objectId?: string;
  objectType?: string;
  originalFilename?: string;
  rawThumbUrl?: string;
  rawUrl?: string;
  thumbUrl?: string;
  url?: string;
}

/** 分片会话初始化结果（后端 MultipartInitResult） */
export interface MultipartInitResult {
  fileId: Id;
  uploadId: string;
}

/** 分片记录（后端 SysFilePart） */
export interface SysFilePart {
  eTag?: string;
  id: Id;
  partNumber: number;
  partSize?: number;
}

export interface FileUploadForm {
  channelCode?: string;
  configId?: string;
  module?: string;
  objectId?: string;
  objectType?: string;
  thumbHeight?: number;
  thumbWidth?: number;
}

/** 文件管理 */
export const fileApi = {
  /** 上传（file 必填，thumbnail 可选，其余进表单） */
  upload(file: File, form: FileUploadForm = {}, thumbnail?: File) {
    // 必须用 RequestClient.upload()：它负责构造 FormData 并设置 multipart 头。
    // 用 post() 传 FormData 会被默认 application/json 头序列化成 {"file":{}}，
    // 后端收到非 multipart 请求而报 1500（上传一点保存就失败）。
    const payload: Record<string, any> & { file: File } = { file, ...form };
    if (thumbnail) {
      payload.thumbnail = thumbnail;
    }
    return requestClient.upload<FileDTO>('/file/upload', payload);
  },
  get(id: Id) {
    return get<FileDTO>('/file/get', { id });
  },
  objects(objectType: string, objectId: string) {
    return get<FileDTO[]>('/file/objects', { objectId, objectType });
  },
  list(params?: Record<string, any>) {
    return get<PageResult<FileDTO>>('/file/list', params);
  },
  multipartSupport(configId?: string, channelCode?: string) {
    return get<{ supported: boolean }>('/file/multipart-support', {
      channelCode,
      configId,
    });
  },
  initiate(data: {
    channelCode?: string;
    configId?: string;
    fileSize: number;
    metadata?: Record<string, string>;
    module?: string;
    objectId?: string;
    objectType?: string;
    originalFilename: string;
  }) {
    return requestClient.post<MultipartInitResult>('/file/initiate', data);
  },
  uploadPart(file: File, part: { fileId: Id; partNumber: number }) {
    // 同 upload()：分片上传也走 upload()，保证 multipart 头正确
    return requestClient.upload<SysFilePart>('/file/upload-part', {
      file,
      fileId: part.fileId,
      partNumber: String(part.partNumber),
    });
  },
  complete(id: Id) {
    return requestClient.post<null>('/file/complete', {
      id,
    } satisfies IdRequest);
  },
  abort(id: Id) {
    return requestClient.post<null>('/file/abort', { id } satisfies IdRequest);
  },
  parts(fileId: Id) {
    return get<SysFilePart[]>('/file/parts', { fileId });
  },
};
