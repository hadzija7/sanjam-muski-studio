import { handleRemindersRequest } from "../../server/cron-api.js";

export const GET = (request: Request) => handleRemindersRequest(request, process.env);
