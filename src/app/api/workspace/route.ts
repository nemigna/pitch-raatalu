import { z } from 'zod';
import { endpoint, authorize, json, readBody, ApiError } from '@/lib/api';
import { boardSchema } from '@/features/production/model';
import { saveBoard } from '@/lib/storage';

export const PUT = endpoint(async request=>{
  await authorize(request);
  const {id,...board}=await readBody(request, boardSchema.extend({id:z.uuid()}));
  const revision=await saveBoard(id,board).catch(()=>{throw new ApiError(500,'Could not save the board. Try again.');});
  if(revision===-1) throw new ApiError(404,'This screenplay was deleted.');
  if(!revision) throw new ApiError(409,'This board changed elsewhere. Reload before editing again.');
  return json({revision});
});
