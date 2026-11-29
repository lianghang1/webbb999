import { eventHandler, getQuery } from 'h3';
import { ensureBizData, getMaintenanceFees } from '~/utils/cemetery-biz-store';
import { getPlots } from '~/utils/cemetery-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import { firstQueryString } from '~/utils/query';
import { unAuthorizedResponse, useResponseSuccess } from '~/utils/response';

/** 缴费到期时间：缴纳时间 + 管理周期（年） */
function addYears(paidAt: string, years: number): string {
  const base = new Date(paidAt.replaceAll('-', '/'));
  if (Number.isNaN(base.getTime())) {
    return '';
  }
  base.setFullYear(base.getFullYear() + years);
  return formatterLike(base);
}

function formatterLike(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  ensureBizData();
  const query = getQuery(event);
  const parkId = firstQueryString(query.parkId);
  const keyword = (firstQueryString(query.keyword) ?? '').trim();

  const plotMap = new Map(getPlots().map((p) => [p.id, p]));
  let list = getMaintenanceFees().map((item) => {
    const plot = plotMap.get(item.plotId);
    const expireAt = addYears(item.paidAt, item.cycleYears);
    const expireMs = expireAt ? new Date(`${expireAt}T23:59:59`).getTime() : 0;
    const dueSoon =
      expireMs > 0 && expireMs - Date.now() < 365 * 24 * 3600 * 1000;
    return {
      ...item,
      plotCode: plot?.code ?? '-',
      parkId: plot?.parkId ?? '',
      expireAt,
      dueSoon,
    };
  });
  if (parkId) {
    list = list.filter((item) => item.parkId === parkId);
  }
  if (keyword) {
    list = list.filter(
      (item) =>
        item.plotCode.includes(keyword) || item.receiptNo.includes(keyword),
    );
  }
  return useResponseSuccess(list);
});
