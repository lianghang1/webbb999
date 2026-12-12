import type { RouteRecordRaw } from 'vue-router';

import { $t } from '#/locales';

const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'lucide:package',
      order: 2,
      title: $t('goods.title'),
    },
    name: 'Goods',
    path: '/goods',
    children: [
      {
        name: 'GoodsList',
        path: 'list',
        component: () => import('#/views/goods/index.vue'),
        meta: {
          icon: 'lucide:package-open',
          title: $t('goods.list'),
        },
      },
    ],
  },
];

export default routes;
