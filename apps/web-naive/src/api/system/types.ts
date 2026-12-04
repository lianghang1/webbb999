/** 系统管理模块公共类型：对齐后端实体与统一分页契约 */

/** 后端统一分页结果（PageResult） */
export interface PageResult<T> {
  list: T[];
  pageNum: number;
  pageSize: number;
  total: number;
}

/** 后端统一响应包装（R） */
export interface R<T> {
  code: number;
  data: T;
  message: string;
}

/** 仅 id 的请求体 */
export interface IdRequest {
  id: string;
}

/** 主键统一为字符串（雪花 id 精度安全） */
export type Id = string;

export interface SysTenant {
  createTime?: string;
  expireTime?: string;
  id: Id;
  packageId?: Id;
  remark?: string;
  status?: number;
  tenantCode: string;
  tenantName: string;
}

export interface SysTenantPackage {
  createTime?: string;
  id: Id;
  /** 已分配菜单数（plan 聚合） */
  menuCount?: number;
  packageCode: string;
  packageName: string;
  remark?: string;
  status?: number;
  /** 已开通该套餐的租户数（plan 聚合） */
  tenantCount?: number;
}

export interface SysUser {
  accountType?: string;
  /** 归属租户（plan 查询返回） */
  tenantId?: string;
  /** 该租户下部门 ID（plan 查询返回） */
  deptId?: Id;
  /** 部门名（plan 关联 sys_dept 返回） */
  deptName?: string;
  /** 角色名，逗号分隔（plan 子查询聚合返回） */
  roleNames?: string;
  /** 角色 ID，前后补逗号（如 ,1,5,），供列表角色筛选（UserDetail.roleIds 为 Id[]，故用此名区分） */
  roleIdList?: string;
  /** 租户名称（plan 关联 sys_tenant 返回，平台超管看全部时用于区分） */
  tenantName?: string;
  /** 创建时间 */
  createTime?: string;
  /** 最后登录时间（最近一次成功登录） */
  lastLoginTime?: string;
  email?: string;
  id: Id;
  maxSessions?: number;
  mobile?: string;
  /** 昵称存于 SysUserProfile，用户列表走 UserListPlan 关联查询返回 */
  nickname?: string;
  password?: string;
  /** 性别 0未知 1男 2女 */
  sex?: number;
  remark?: string;
  status?: number;
  username: string;
}

/** 用户详情回显（编辑抽屉用） */
export interface UserDetail extends SysUser {
  roleIds?: Id[];
}

/** 部门树节点 */
export interface DeptTreeNode {
  id: Id;
  deptName: string;
  parentId?: Id;
  sortNo?: number;
  leaderId?: Id;
  status?: number;
  /** 该部门直属用户数（后端 tree 接口聚合） */
  userCount?: number;
  children?: DeptTreeNode[];
}

export interface SysUserTenant {
  deptId?: Id;
  id: Id;
  status?: number;
  tenantId: Id;
  userId: Id;
}

export interface SysDept {
  deptName: string;
  id: Id;
  leaderId?: Id;
  parentId?: Id;
  sortNo?: number;
  status?: number;
  tenantId?: Id;
}

export interface SysRole {
  /** 是否内置角色（内置不可编辑/删除） */
  builtIn?: boolean;
  createTime?: string;
  dataScope?: string;
  dataScopeDeptIds?: string;
  id: Id;
  /** 已分配菜单数（plan 聚合） */
  menuCount?: number;
  remark?: string;
  roleCode: string;
  roleName: string;
  /** 角色类型：PLATFORM_ADMIN / TENANT_ADMIN / NORMAL */
  roleType?: string;
  sortNo?: number;
  status?: number;
  tenantId?: Id;
  /** 租户名（plan 关联，平台超管看全部时展示） */
  tenantName?: string;
  /** 已分配用户数（plan 聚合） */
  userCount?: number;
}

export interface SysMenu {
  apiPattern?: string;
  children?: SysMenu[];
  component?: string;
  icon?: string;
  id: Id;
  menuName: string;
  menuScope?: string;
  menuType: string;
  parentId?: Id;
  path?: string;
  permission?: string;
  sortNo?: number;
  visible?: boolean;
}

/** 审计日志 */
export interface SysLoginLog {
  authType?: string;
  browser?: string;
  costMs?: number;
  deviceId?: string;
  id: Id;
  ip?: string;
  loginLocation?: string;
  loginTime?: string;
  os?: string;
  params?: string;
  reason?: string;
  reasonCode?: string;
  source?: string;
  success?: boolean;
  tenantCode?: string;
  traceId?: string;
  userAgent?: string;
  userId?: Id;
  username?: string;
}

export interface SysOperateLog {
  errorMsg?: string;
  id: Id;
  ip?: string;
  method?: string;
  module?: string;
  operation?: string;
  operTime?: string;
  operUserId?: Id;
  operUserName?: string;
  params?: string;
  success?: boolean;
  tenantId?: Id;
  uri?: string;
}

/** 字典 & 参数 */
export interface SysDict {
  createTime?: string;
  dictCode: string;
  dictName: string;
  id: Id;
  remark?: string;
  status?: number;
}

export interface SysDictOption {
  dictId?: Id;
  id: Id;
  optionCode: string;
  optionLabel: string;
  sortNo?: number;
  status?: number;
  tenantId?: Id;
}

export interface DictOptionValue {
  code: string;
  label: string;
  sortNo?: number;
}

export interface SysConfig {
  configGroup?: string;
  configKey: string;
  /** 后端 ConfigVO：needEncrypt=true 时为占位符（非真实值），false 时为明文 */
  configValue?: string;
  createBy?: string;
  createTime?: string;
  id: Id;
  needEncrypt?: boolean;
  remark?: string;
  tenantId?: Id;
  updateBy?: string;
  updateTime?: string;
  valueType?: string;
}

/** ============ 消息中心 ============ */

/** 消息模板：一个模板覆盖多渠道内容 */
export interface SysMessageTemplate {
  channelContents?: string;
  createTime?: string;
  defaultChannel?: Id;
  id: Id;
  remark?: string;
  status?: number;
  templateCode: string;
  templateName: string;
  templateType?: string;
  tenantId?: Id;
  updateTime?: string;
  variables?: string;
}

/** 统一消息记录：待发队列 + 发送台账 */
export interface SysMessage {
  bizId?: string;
  channelCode?: string;
  configId?: string;
  content?: string;
  createTime?: string;
  failReason?: string;
  id: Id;
  maxRetry?: number;
  nextSendTime?: string;
  params?: string;
  recipient?: string;
  recipientName?: string;
  retryCount?: number;
  sentTime?: string;
  status?: string;
  templateCode?: string;
  title?: string;
}

/** 站内信：铃铛数据源 */
export interface SysUserMessage {
  bizId?: string;
  category?: string;
  content?: string;
  createTime?: string;
  id: Id;
  messageId?: Id;
  readFlag?: boolean;
  readTime?: string;
  /** 公告置顶标记 */
  topFlag?: boolean;
  title: string;
}

/** ============ 定时任务管理 ============ */

/** 任务管理视图（代码注册表 + 表覆盖 + 最近执行） */
export interface JobVO {
  className?: string;
  codeCron?: string;
  cron?: string;
  description?: string;
  enabled?: boolean;
  jobKey: string;
  jobName: string;
  lastRunStatus?: string;
  lastRunTime?: string;
  params?: Record<string, string>;
  source?: string;
}

/** 任务执行日志 */
export interface SysJobRunLog {
  costMillis?: number;
  endTime?: string;
  errorMsg?: string;
  id: Id;
  jobKey?: string;
  jobName?: string;
  startTime?: string;
  status?: string;
  traceId?: string;
}

/** 任务配置保存请求 */
export interface JobSaveRequest {
  cron?: string;
  description?: string;
  enabled?: boolean;
  jobKey: string;
  params?: Record<string, string>;
}

/** ============ 通知公告 ============ */

/** 公告视图（一条公告聚合一条，含已读统计） */
export interface NoticeVO {
  bizId: string;
  content?: string;
  createTime?: string;
  publisher?: string;
  publishStatus?: string;
  publishTime?: string;
  readCount?: number;
  receiverCount?: number;
  scopeType?: string;
  scopeValue?: string;
  title: string;
  topFlag?: boolean;
}

/** 公告发布请求 */
export interface NoticePublishRequest {
  content: string;
  publishTime?: string;
  scopeType: string;
  scopeValue?: string[];
  title: string;
  topFlag?: boolean;
}

/** ============ 数据变更痕迹 ============ */
/** 字段级变更明细 */
export interface FieldChangeVO {
  field?: string;
  newValue?: string;
  oldValue?: string;
}

/** 数据变更痕迹视图 */
export interface ChangeLogVO {
  businessName?: string;
  changes?: FieldChangeVO[];
  id: Id;
  occurredAt?: string;
  operateType?: string;
  operator?: string;
  recordId?: string;
  tableName?: string;
  traceId?: string;
}
