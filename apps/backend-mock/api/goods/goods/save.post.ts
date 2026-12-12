import { eventHandler, readBody } from 'h3';
import { saveGoodsAggregate } from '~/utils/goods-store';
import { verifyAccessToken } from '~/utils/jwt-utils';
import {
  unAuthorizedResponse,
  useResponseError,
  useResponseSuccess,
} from '~/utils/response';

export default eventHandler(async (event) => {
  const userinfo = verifyAccessToken(event);
  if (!userinfo) return unAuthorizedResponse(event);
  const body = await readBody(event);
  if (!body?.goodsCode) return useResponseError('商品编码不能为空');
  if (!body?.goodsName) return useResponseError('商品名称不能为空');
  const saved = saveGoodsAggregate(body);
  return useResponseSuccess(saved);
});
