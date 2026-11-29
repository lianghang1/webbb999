import { eventHandler, readBody } from 'h3';
import {
  createMaintenanceFee,
  ensureBizData,
} from '~/utils/cemetery-biz-store';
import { findPlotById } from '~/utils/cemetery-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import {
  unAuthorizedResponse,
  useResponseError,
  useResponseSuccess,
} from '~/utils/response';

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  ensureBizData();
  const body = await readBody(event);
  if (!body?.plotId || !body?.cycleYears) {
    return useResponseError('缺少必填项：格位 / 管理周期');
  }
  const plot = findPlotById(String(body.plotId));
  if (!plot) {
    return useResponseError('格位不存在');
  }
  if (!plot.price) {
    return useResponseError('该格位未定价，请先在价目管理中维护');
  }
  const amount = Number(body.amount);
  const item = createMaintenanceFee({
    cycleYears: Number(body.cycleYears),
    amount:
      Number.isFinite(amount) && amount > 0
        ? Math.round(amount)
        : Math.round(plot.price * 0.02),
    method: body.method ?? 'cash',
    plotId: plot.id,
  });
  return useResponseSuccess(item);
});
