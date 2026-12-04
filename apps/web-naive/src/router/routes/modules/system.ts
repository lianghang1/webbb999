import type { RouteRecordRaw } from 'vue-router';

/** 系统管理模块：对齐后端 IAM/审计/字典/配置/文件接口 */
const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'lucide:settings-2',
      order: 100,
      title: '系统管理',
      // 父级目录按任一子系统权限显示，避免无权限用户看到空分组
      authority: [
        'platform:tenant:list',
        'platform:package:list',
        'platform:user:list',
        'platform:dept:list',
        'platform:role:list',
        'platform:menu:list',
        'platform:dict:list',
        'platform:config:list',
        'platform:file:list',
        'platform:online:list',
        'platform:message:list',
        'platform:job:list',
        'platform:notice:list',
        'platform:change-log:list',
      ],
    },
    name: 'System',
    path: '/system',
    children: [
      {
        name: 'SystemTenant',
        path: 'tenant',
        component: () => import('#/views/system/tenant/index.vue'),
        meta: {
          icon: 'lucide:building',
          title: '租户管理',
          authority: ['platform:tenant:list'],
        },
      },
      {
        name: 'SystemPackage',
        path: 'package',
        component: () => import('#/views/system/package/index.vue'),
        meta: {
          icon: 'lucide:package',
          title: '套餐管理',
          authority: ['platform:package:list'],
        },
      },
      {
        name: 'SystemUser',
        path: 'user',
        component: () => import('#/views/system/user/index.vue'),
        meta: {
          icon: 'lucide:users',
          title: '用户管理',
          authority: ['platform:user:list'],
        },
      },
      {
        name: 'SystemDept',
        path: 'dept',
        component: () => import('#/views/system/dept/index.vue'),
        meta: {
          icon: 'lucide:network',
          title: '部门管理',
          authority: ['platform:dept:list'],
        },
      },
      {
        name: 'SystemRole',
        path: 'role',
        component: () => import('#/views/system/role/index.vue'),
        meta: {
          icon: 'lucide:shield',
          title: '角色管理',
          authority: ['platform:role:list'],
        },
      },
      {
        name: 'SystemMenu',
        path: 'menu',
        component: () => import('#/views/system/menu/index.vue'),
        meta: {
          icon: 'lucide:menu',
          title: '菜单管理',
          authority: ['platform:menu:list'],
        },
      },
      {
        name: 'SystemDict',
        path: 'dict',
        component: () => import('#/views/system/dict/index.vue'),
        meta: {
          icon: 'lucide:list',
          title: '字典管理',
          authority: ['platform:dict:list'],
        },
      },
      {
        name: 'SystemConfig',
        path: 'config',
        component: () => import('#/views/system/config/index.vue'),
        meta: {
          icon: 'lucide:sliders-horizontal',
          title: '参数配置',
          authority: ['platform:config:list'],
        },
      },
      {
        name: 'SystemFile',
        path: 'file',
        component: () => import('#/views/system/file/index.vue'),
        meta: {
          icon: 'lucide:file',
          title: '文件管理',
          authority: ['platform:file:list'],
        },
      },
      {
        name: 'SystemOnline',
        path: 'online',
        component: () => import('#/views/system/online/index.vue'),
        meta: {
          icon: 'lucide:monitor',
          title: '在线会话',
          authority: ['platform:online:list'],
        },
      },
      {
        name: 'SystemMessageTemplate',
        path: 'message/template',
        component: () => import('#/views/system/message/template/index.vue'),
        meta: {
          icon: 'lucide:mail',
          title: '消息模板',
          authority: ['platform:message:list'],
        },
      },
      {
        name: 'SystemMessageRecord',
        path: 'message/record',
        component: () => import('#/views/system/message/record/index.vue'),
        meta: {
          icon: 'lucide:list-checks',
          title: '消息记录',
          authority: ['platform:message:list'],
        },
      },
      {
        name: 'SystemMessageConfig',
        path: 'message/config',
        component: () => import('#/views/system/message/config/index.vue'),
        meta: {
          icon: 'lucide:sliders-horizontal',
          title: '消息配置',
          authority: ['platform:message:list'],
        },
      },
      {
        name: 'SystemMessageInbox',
        path: 'message/inbox',
        component: () => import('#/views/system/message/inbox/index.vue'),
        meta: {
          icon: 'lucide:inbox',
          title: '站内信',
          authority: ['platform:message:list'],
        },
      },
      {
        name: 'SystemNotice',
        path: 'notice',
        component: () => import('#/views/system/notice/index.vue'),
        meta: {
          icon: 'lucide:megaphone',
          title: '通知公告',
          authority: ['platform:notice:list'],
        },
      },
      {
        name: 'SystemJob',
        path: 'job',
        component: () => import('#/views/system/job/index.vue'),
        meta: {
          icon: 'lucide:timer',
          title: '定时任务',
          authority: ['platform:job:list'],
        },
      },
      {
        name: 'SystemChangeLog',
        path: 'change-log',
        component: () => import('#/views/system/change-log/index.vue'),
        meta: {
          icon: 'lucide:history',
          title: '变更痕迹',
          authority: ['platform:change-log:list'],
        },
      },
    ],
  },
  {
    meta: {
      icon: 'lucide:scroll-text',
      order: 110,
      title: '审计日志',
      authority: ['platform:audit:list'],
    },
    name: 'Audit',
    path: '/audit',
    children: [
      {
        name: 'AuditIndex',
        path: '',
        component: () => import('#/views/system/audit/index.vue'),
        meta: {
          icon: 'lucide:scroll-text',
          title: '审计日志',
          authority: ['platform:audit:list'],
        },
      },
    ],
  },
];

export default routes;
